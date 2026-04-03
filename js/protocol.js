// 机器语言通信协议模块 - 优化版
const Protocol = {
    TYPES: {
        DELEGATE: 'DELEGATE',      // 委托请求
        RESULT: 'RESULT',          // 结果返回
        QUERY: 'QUERY',            // 查询
        FEEDBACK: 'FEEDBACK'       // 反馈
    },
    
    PRIORITY: {
        LOW: 'low',
        NORMAL: 'normal',
        HIGH: 'high'
    },
    
    // 创建委托消息
    createDelegateMessage(taskData) {
        return {
            type: this.TYPES.DELEGATE,
            version: '1.0',
            taskId: this.generateTaskId(),
            timestamp: Date.now(),
            priority: taskData.priority || this.PRIORITY.NORMAL,
            payload: {
                userMessage: taskData.userMessage,
                conversationHistory: this.serializeHistory(taskData.conversationHistory),
                context: {
                    persona: taskData.persona,
                    summary: taskData.summary,
                    longTermMemory: taskData.longTermMemory,
                    stats: taskData.stats
                },
                expectedFormat: taskData.expectedFormat || 'detailed',
                constraints: {
                    maxTokens: taskData.maxTokens || 4000,
                    responseStyle: 'concise' // concise | detailed | code
                }
            }
        };
    },
    
    // 序列化对话历史（精简版）
    serializeHistory(history) {
        if (!history || history.length === 0) return [];
        
        // 保留关键信息
        return history.slice(-10).map(msg => ({
            r: msg.role === 'user' ? 'u' : 'a', // u=user, a=assistant
            c: msg.content.slice(0, 500),       // 截断长内容
            t: msg.modelType || null
        }));
    },
    
    // 反序列化对话历史
    deserializeHistory(serialized) {
        if (!serialized || !Array.isArray(serialized)) return [];
        
        return serialized.map(msg => ({
            role: msg.r === 'u' ? 'user' : 'assistant',
            content: msg.c,
            modelType: msg.t
        }));
    },
    
    // 创建结果消息
    createResultMessage(taskId, resultData) {
        return {
            type: this.TYPES.RESULT,
            version: '1.0',
            taskId: taskId,
            timestamp: Date.now(),
            status: resultData.status || 'completed',
            payload: {
                result: resultData.result,
                reasoning: resultData.reasoning, // 思考过程
                confidence: resultData.confidence || 0.9,
                tokensUsed: resultData.tokensUsed || 0,
                extractedMemory: this.extractStructuredMemory(resultData.result),
                suggestions: resultData.suggestions || []
            }
        };
    },
    
    // 提取结构化记忆
    extractStructuredMemory(content) {
        if (!content) return null;
        
        let memory = null;
        
        // 尝试提取[记忆]标签
        const memoryMatch = content.match(/\[记忆\]([\s\S]*?)\[\/记忆\]/);
        if (memoryMatch) {
            try {
                memory = JSON.parse(memoryMatch[1]);
            } catch (e) {
                memory = { content: memoryMatch[1].trim(), type: 'text' };
            }
        }
        
        // 尝试提取[置信度]
        let confidence = null;
        const confidenceMatch = content.match(/\[置信度[:\s]?(\d+\.?\d*)\]/);
        if (confidenceMatch) {
            confidence = parseFloat(confidenceMatch[1]);
        }
        
        return { memory, confidence };
    },
    
    // 解析慢模型输出
    parseSlowModelOutput(rawOutput) {
        if (!rawOutput) return { text: '' };
        
        let parsed = { text: rawOutput };
        
// 提取结果
        const resultMatch = rawOutput.match(/\[结果\]([\s\S]*?)\[\/结果\]/);
        if (resultMatch) {
            parsed.result = resultMatch[1].trim();
        }
        
        // 提取置信度
        const confidenceMatch = rawOutput.match(/\[置信度[:\s]?(\d+\.?\d*)\]/);
        if (confidenceMatch) {
            parsed.confidence = parseFloat(confidenceMatch[1]);
        }
        
        // 提取记忆
        const memoryMatch = rawOutput.match(/\[记忆\]([\s\S]*?)\[\/记忆\]/);
        if (memoryMatch) {
            try {
                parsed.memory = JSON.parse(memoryMatch[1]);
            } catch (e) {
                parsed.memory = memoryMatch[1].trim();
            }
        }
        
        // 提取思考过程（如果是推理模型）
        if (rawOutput.includes('reasoning_content') || rawOutput.includes('思考') || rawOutput.includes('分析')) {
            // 简单提取think标签
            const thinkMatch = rawOutput.match(/<think>([\s\S]*?)<\/think>/);
            if (thinkMatch) {
                parsed.reasoning = thinkMatch[1].trim();
            }
        }
        
        return parsed;
    },
    
    // 构建慢模型提示
    buildSlowModelPrompt(userMessage, context) {
        // 使用Prompts模板
        const history = this.deserializeHistory(context.conversationHistory);
        const promptContext = {
            persona: context.systemPrompt || '',
            recentHistory: history,
            summary: context.summary || null,
            longTermMemory: context.longTermMemory || []
        };
        
        return Prompts.buildSlowModelMessages(userMessage, promptContext);
    },
    
    // 生成任务ID
    generateTaskId() {
        return 'task_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
    },
    
    // 序列化（用于日志）
    serialize(message) {
        return JSON.stringify(message, null, 2);
    },
    
    // 反序列化
    deserialize(jsonStr) {
        try { return JSON.parse(jsonStr); } 
        catch (e) { return null; }
    }
};
window.Protocol = Protocol;
