// 记忆层模块 - 智能上下文管理
const Memory = {
    stores: {
        persona: '',
        conversation: [],      // 当前对话
        summary: null,         // 对话摘要
        longTerm: []          // 长期记忆
    },
    
    // 限制配置
    limits: {
        personaMaxLength: 500,
        conversationMaxMessages: 20,    // 超过20条消息考虑压缩
        summaryThreshold: 6,             // 6条消息后生成摘要
        compactThreshold: 150,           // token阈值（简化版用消息数）
        maxCompactFiles: 5,
        recentHistoryCount: 6           // 保留最近3轮对话
    },
    
    stats: {
        totalTokens: 0,
        fastCalls: 0,
        slowCalls: 0
    },
    
    init() {
        const savedLongTerm = localStorage.getItem('fastSlowLongTerm');
        if (savedLongTerm) {
            try { this.stores.longTerm = JSON.parse(savedLongTerm); } 
            catch (e) { this.stores.longTerm = []; }
        }
        this.stores.conversation = [];
        this.stores.summary = localStorage.getItem('fastSlowSummary') || null;
    },
    
    estimateTokens(text) {
        if (!text) return 0;
        const chineseChars = (text.match(/[\u4e00-\u9fff]/g) || []).length;
        const otherChars = text.length - chineseChars;
        return Math.ceil(chineseChars * 1.5) + Math.ceil(otherChars / 4);
    },
    
    setPersona(text) {
        this.stores.persona = text;
    },
    
    addMessage(role, content, modelType = 'fast') {
        this.stores.conversation.push({ role, content, modelType, timestamp: Date.now() });
        
        const tokens = this.estimateTokens(content);
        this.stats.totalTokens += tokens;
        
        // 检查是否需要生成摘要
        this.checkSummary();
        
        return this.getStats();
    },
    
    // 获取对话历史
    getConversationContext() {
        return this.stores.conversation;
    },
    
    // 获取最近对话（用于快速回复）
    getRecentHistory(count = 6) {
        return this.stores.conversation.slice(-count);
    },
    
    // 获取上下文（供模型使用）
    getContext() {
        return {
            persona: this.stores.persona,
            recentHistory: this.getRecentHistory(this.limits.recentHistoryCount),
            summary: this.stores.summary,
            longTermMemory: this.stores.longTerm,
            totalMessages: this.stores.conversation.length
        };
    },
    
    // 获取慢模型上下文
    getSlowModelContext() {
        return {
            systemPrompt: this.buildSystemPrompt(),
            conversationHistory: this.getConversationContext(),
            longTermMemory: this.stores.longTerm,
            currentStats: this.getStats()
        };
    },
    
    buildSystemPrompt() {
        const parts = [];
        if (Config.current.enablePersona && this.stores.persona) {
            parts.push(`## 性格设定\n${this.stores.persona}`);
        }
        if (this.stores.summary) {
            parts.push(`## 对话摘要\n${this.stores.summary}`);
        }
        if (Config.current.enableLongTerm && this.stores.longTerm.length > 0) {
            parts.push(`## 已知信息\n${JSON.stringify(this.stores.longTerm.slice(-10), null, 2)}`);
        }
        return parts.join('\n\n');
    },
    
    // 检查是否需要生成摘要
    checkSummary() {
        const msgCount = this.stores.conversation.length;
        
        // 达到阈值且没有摘要，生成摘要
        if (msgCount >= this.limits.summaryThreshold && !this.stores.summary) {
            this.generateSummaryAsync();
        }
    },
    
    // 异步生成摘要
    async generateSummaryAsync() {
        if (this.stores.conversation.length < this.limits.summaryThreshold) return;
        
        try {
            const summary = await Prompts.generateSummary(this.stores.conversation);
            if (summary) {
                this.stores.summary = summary;
                localStorage.setItem('fastSlowSummary', summary);
                
                // 压缩旧对话，保留最近几条
                this.compact();
                
                console.log('对话摘要已生成:', summary.slice(0, 100) + '...');
            }
        } catch (e) {
            console.warn('Summary generation failed:', e);
        }
    },
    
    // 压缩对话（Claude Code策略）
    compact() {
        if (this.stores.conversation.length <= 4) return;
        
        // 保留最近的对话
        const recentCount = this.limits.recentHistoryCount;
        const recent = this.stores.conversation.slice(-recentCount);
        
        // 保留开头几条重要对话
        const keepFirst = this.stores.conversation.slice(0, 2);
        
        // 创建压缩摘要
        const summaryNote = {
            role: 'system',
            content: `[对话已压缩，摘要: ${this.stores.summary?.slice(0, 100) || '见上方摘要'}]`,
            timestamp: Date.now(),
            isCompact: true
        };
        
        // 只保留：开头+摘要+最近
        this.stores.conversation = [...keepFirst, summaryNote, ...recent];
        
        console.log(`对话压缩完成，保留${this.stores.conversation.length}条消息`);
    },
    
    // 从慢模型结果中提取记忆
    extractMemory(slowResult) {
        if (slowResult.includes('[记忆]')) {
            const match = slowResult.match(/\[记忆\]([\s\S]*?)\[\/记忆\]/);
            if (match) {
                try {
                    const memory = JSON.parse(match[1]);
                    this.addLongTermMemory(memory);
                } catch (e) {
                    // 尝试直接添加文本
                    this.addLongTermMemory({ content: match[1].trim(), type: 'text' });
                }
            }
        }
    },
    
    addLongTermMemory(memory) {
        this.stores.longTerm.push({ ...memory, timestamp: Date.now() });
        
        // 限制大小
        if (this.stores.longTerm.length > 100) {
            this.stores.longTerm = this.stores.longTerm.slice(-100);
        }
        
        localStorage.setItem('fastSlowLongTerm', JSON.stringify(this.stores.longTerm));
    },
    
    clearLongTerm() {
        this.stores.longTerm = [];
        localStorage.removeItem('fastSlowLongTerm');
    },
    
    clearConversation() {
        this.stores.conversation = [];
        this.stores.summary = null;
        localStorage.removeItem('fastSlowSummary');
        this.stats = { totalTokens: 0, fastCalls: 0, slowCalls: 0 };
    },
    
    getStats() {
        const conversationTokens = this.estimateTokens(
            this.stores.conversation.map(m => m.content).join('')
        );
        return {
            conversationCount: this.stores.conversation.length,
            conversationTokens,
            totalTokens: this.stats.totalTokens,
            fastCalls: this.stats.fastCalls,
            slowCalls: this.stats.slowCalls,
            longTermCount: this.stores.longTerm.length,
            hasSummary: !!this.stores.summary
        };
    },
    
    incrementFastCalls() { this.stats.fastCalls++; },
    incrementSlowCalls() { this.stats.slowCalls++; }
};
window.Memory = Memory;
