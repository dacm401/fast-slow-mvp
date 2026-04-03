// 路由/委托模块 - 优化版
const Router = {
    pendingTasks: new Map(),
    
    // 复杂度关键词（扩展版）
    complexityKeywords: {
        high: [
            '代码', '编程', '写代码', 'debug', 'bug', '算法', '实现', '设计模式',
            '系统设计', '架构', '详细', '深入', '全面', '解释原理', '为什么',
            '帮我写', '写一个', '如何实现', '代码优化', '性能优化',
            '复杂', '规划', '分析', '研究', '调研'
        ],
        medium: [
            '比较', '对比', '区别', '建议', '推荐', '介绍', '总结', '概括',
            '如何', '什么意思', '是什么', '有什么用', '帮我'
        ],
        low: [
            '天气', '时间', '日期', '计算', '问候', '你好', '谢谢', '好的',
            '是的', '不是', '几岁', '多大', '简单', '随便'
        ]
    },
    
    // 判断是否需要委托
    shouldDelegate(userMessage) {
        const threshold = Config.thresholds[Config.current.delegateThreshold];
        const message = userMessage.toLowerCase();
        
        let highScore = 0, mediumScore = 0, lowScore = 0;
        
        this.complexityKeywords.high.forEach(kw => {
            if (message.includes(kw.toLowerCase())) highScore += 2;
        });
        this.complexityKeywords.medium.forEach(kw => {
            if (message.includes(kw.toLowerCase())) mediumScore += 1;
        });
        this.complexityKeywords.low.forEach(kw => {
            if (message.includes(kw.toLowerCase())) lowScore += 1;
        });
        
        // 长度评分
        const lengthScore = Math.min(message.length / 100, 3);
        
        // 历史长度评分
        const historyLength = Memory.getConversationContext().length;
        const historyScore = historyLength > 15 ? 2 : (historyLength > 8 ? 1 : 0);
        
        // 综合评分
        const totalScore = highScore + mediumScore * 0.5 + lowScore * -0.5 + lengthScore + historyScore;
        
        switch (threshold.complexityScore) {
            case 0.3: return totalScore >= 1;
            case 0.5: return totalScore >= 2;
            case 0.8: return totalScore >= 4;
            default: return totalScore >= 2;
        }
    },
    
    // 主路由 - 快速返回
    async route(userMessage) {
        // 获取上下文
        const context = Memory.getContext();
        
        // 快模型处理（使用优化后的prompt）
        const fastResponse = await this.fastModelProcess(userMessage, context);
        
        // 判断是否委托
        const needsDelegate = this.shouldDelegate(userMessage);
        
        if (needsDelegate) {
            const taskId = Protocol.generateTaskId();
            
            // 立即返回，后台处理
            setTimeout(() => {
                this.slowModelProcessInBackground(taskId, userMessage);
            }, 100);
            
            return {
                content: fastResponse.content,
                delegated: true,
                taskId: taskId,
                tokens: { fast: fastResponse.tokens }
            };
        }
        
        return {
            content: fastResponse.content,
            delegated: false,
            tokens: { fast: fastResponse.tokens }
        };
    },
    
    // 快模型处理
    async fastModelProcess(userMessage, context) {
        // 使用优化的Prompt模板
        const messages = Prompts.buildFastModelMessages(userMessage, context);
        
        const response = await Model.call(Config.current.fastModel, messages, { 
            type: 'fast',
            maxTokens: Config.current.maxTokens 
        });
        
        Memory.incrementFastCalls();
        return response;
    },
    
    // 后台慢模型处理
    async slowModelProcessInBackground(taskId, userMessage) {
        try {
            UI.showDelegateIndicator(true);
            
            const context = Memory.getSlowModelContext();
            
// 使用优化的Prompt模板
            const messages = Prompts.buildSlowModelMessages(userMessage, context);
            
            const response = await Model.call(Config.current.slowModel, messages, {
                type: 'slow',
                maxTokens: Config.current.maxTokens * 2,
                background: true // 标记为后台任务，不重试429/529
            });
            
            Memory.incrementSlowCalls();
            
            // 解析结果
            const parsed = Protocol.parseSlowModelOutput(response.content);
            
            // 提取记忆
            if (parsed.memory) {
                Memory.addLongTermMemory(parsed.memory);
            }
            
            // 格式化输出
            const formatted = await this.formatSlowModelResult(parsed, userMessage);
            
            // 追加显示
            UI.appendDelegatedMessage(formatted, response.tokens, parsed.reasoning);
            
            UI.showDelegateIndicator(false);
            
        } catch (error) {
            console.error('Background slow model error:', error);
            UI.showDelegateIndicator(false);
            
            // 不显示详细错误，保持用户体验
            if (!error.message.includes('429') && !error.message.includes('529')) {
                UI.showToast('深度思考未完成', 'error');
            }
        }
    },
    
    // 格式化慢模型结果
    async formatSlowModelResult(parsed, originalMessage) {
        // 如果有结构化结果
        if (parsed.result) {
            return parsed.result;
        }
        
        // 使用优化后的格式化prompt
        const messages = Prompts.buildFormatMessages(originalMessage, parsed.text);
        
        const response = await Model.call(Config.current.fastModel, messages, {
            type: 'fast',
            maxTokens: Math.min(Config.current.maxTokens, 2000)
        });
        
        return response.content;
    }
};
window.Router = Router;
