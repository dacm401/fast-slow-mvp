// 配置管理模块
const Config = {
    defaults: {
        fastModel: 'deepseek-ai/DeepSeek-V2.5',
        fastApiKey: '',
        fastBaseUrl: 'https://api.siliconflow.cn/v1',
        slowModel: 'deepseek-ai/DeepSeek-R1',
        slowApiKey: '',
        slowBaseUrl: 'https://api.siliconflow.cn/v1',
        enablePersona: true,
        personaText: '你是一个聪明、友好的AI助手。回答简洁有条理，善于用简单的语言解释复杂概念。',
        enableConversation: true,
        enableLongTerm: false,
        delegateThreshold: 'medium',
        maxTokens: 8000,
        showTokenStats: true
    },
    current: {},
    // 硅基流动模型（免费/低价）
    models: {
        // === 硅基流动免费模型 ===
        'Qwen/Qwen2.5-7B-Instruct': {
            name: 'Qwen2.5-7B (免费)',
            provider: 'siliconflow',
            baseUrl: 'https://api.siliconflow.cn/v1',
            inputCost: 0, outputCost: 0, maxTokens: 32000
        },
        'THUDM/GLM-4-9B-Chat': {
            name: 'GLM-4-9B (免费)',
            provider: 'siliconflow',
            baseUrl: 'https://api.siliconflow.cn/v1',
            inputCost: 0, outputCost: 0, maxTokens: 32000
        },
        '01-ai/Yi-1.5-9B-Chat': {
            name: 'Yi-1.5-9B (免费)',
            provider: 'siliconflow',
            baseUrl: 'https://api.siliconflow.cn/v1',
            inputCost: 0, outputCost: 0, maxTokens: 32000
        },
        'deepseek-ai/DeepSeek-V2.5': {
            name: 'DeepSeek-V2.5',
            provider: 'siliconflow',
            baseUrl: 'https://api.siliconflow.cn/v1',
            inputCost: 0.0001, outputCost: 0.0001, maxTokens: 32000
        },
        'deepseek-ai/DeepSeek-R1': {
            name: 'DeepSeek-R1 (深度思考)',
            provider: 'siliconflow',
            baseUrl: 'https://api.siliconflow.cn/v1',
            inputCost: 0.001, outputCost: 0.001, maxTokens: 32000,
            isReasoning: true  // 推理模型标志
        },
        // === DeepSeek官方 ===
        'deepseek-chat': {
            name: 'DeepSeek-V3',
            provider: 'deepseek',
            baseUrl: 'https://api.deepseek.com/v1',
            inputCost: 0.00027, outputCost: 0.00107, maxTokens: 64000
        },
        'deepseek-reasoner': {
            name: 'DeepSeek-R1 (官方)',
            provider: 'deepseek',
            baseUrl: 'https://api.deepseek.com/v1',
            inputCost: 0.00055, outputCost: 0.00219, maxTokens: 64000,
            isReasoning: true
        },
        // === 智谱AI ===
        'glm-4-flash': {
            name: 'GLM-4-Flash (免费)',
            provider: 'zhipu',
            baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
            inputCost: 0, outputCost: 0, maxTokens: 128000
        },
        'glm-z1-flash': {
            name: 'GLM-Z1-Flash (深度思考)',
            provider: 'zhipu',
            baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
            inputCost: 0.0001, outputCost: 0.0001, maxTokens: 32000,
            isReasoning: true
        },
        // === Claude ===
        'claude-haiku': {
            name: 'Claude Haiku',
            provider: 'anthropic',
            baseUrl: 'https://api.anthropic.com/v1',
            inputCost: 0.000125, outputCost: 0.000625, maxTokens: 200000
        },
        'claude-sonnet': {
            name: 'Claude Sonnet 4',
            provider: 'anthropic',
            baseUrl: 'https://api.anthropic.com/v1',
            inputCost: 0.0003, outputCost: 0.0015, maxTokens: 200000
        },
        'claude-opus': {
            name: 'Claude Opus 4',
            provider: 'anthropic',
            baseUrl: 'https://api.anthropic.com/v1',
            inputCost: 0.0005, outputCost: 0.0025, maxTokens: 200000
        },
        // === OpenAI ===
        'gpt-4o-mini': {
            name: 'GPT-4o Mini',
            provider: 'openai',
            baseUrl: 'https://api.openai.com/v1',
            inputCost: 0.0000375, outputCost: 0.00015, maxTokens: 128000
        },
        'gpt-4o': {
            name: 'GPT-4o',
            provider: 'openai',
            baseUrl: 'https://api.openai.com/v1',
            inputCost: 0.0003, outputCost: 0.0012, maxTokens: 128000
        }
    },
    thresholds: {
        simple: { name: '简单问题（仅快速回复）', complexityScore: 0.3, keywords: ['天气', '时间', '日期', '计算', '问候'] },
        medium: { name: '中等复杂度', complexityScore: 0.5, keywords: ['解释', '比较', '分析', '建议', '帮助'] },
        complex: { name: '复杂问题', complexityScore: 0.8, keywords: ['代码', '编程', '设计', '架构', '规划', '详细', '深入'] }
    },
    init() {
        const saved = localStorage.getItem('fastSlowConfig');
        if (saved) {
            try { this.current = { ...this.defaults, ...JSON.parse(saved) }; }
            catch (e) { this.current = { ...this.defaults }; }
        } else { this.current = { ...this.defaults }; }
        this.applyToUI();
    },
    applyToUI() {
        document.getElementById('fastModel').value = this.current.fastModel;
        document.getElementById('fastApiKey').value = this.current.fastApiKey;
        document.getElementById('fastBaseUrl').value = this.current.fastBaseUrl || this.defaults.fastBaseUrl;
        document.getElementById('slowModel').value = this.current.slowModel;
        document.getElementById('slowApiKey').value = this.current.slowApiKey;
        document.getElementById('slowBaseUrl').value = this.current.slowBaseUrl || this.defaults.slowBaseUrl;
        document.getElementById('enablePersona').checked = this.current.enablePersona;
        document.getElementById('personaText').value = this.current.personaText;
        document.getElementById('enableConversation').checked = this.current.enableConversation;
        document.getElementById('enableLongTerm').checked = this.current.enableLongTerm;
        document.getElementById('delegateThreshold').value = this.current.delegateThreshold;
        document.getElementById('maxTokens').value = this.current.maxTokens;
        document.getElementById('showTokenStats').checked = this.current.showTokenStats;
    },
    save() {
        this.current = {
            fastModel: document.getElementById('fastModel').value,
            fastApiKey: document.getElementById('fastApiKey').value,
            fastBaseUrl: document.getElementById('fastBaseUrl').value || this.defaults.fastBaseUrl,
            slowModel: document.getElementById('slowModel').value,
            slowApiKey: document.getElementById('slowApiKey').value,
            slowBaseUrl: document.getElementById('slowBaseUrl').value || this.defaults.slowBaseUrl,
            enablePersona: document.getElementById('enablePersona').checked,
            personaText: document.getElementById('personaText').value,
            enableConversation: document.getElementById('enableConversation').checked,
            enableLongTerm: document.getElementById('enableLongTerm').checked,
            delegateThreshold: document.getElementById('delegateThreshold').value,
            maxTokens: parseInt(document.getElementById('maxTokens').value),
            showTokenStats: document.getElementById('showTokenStats').checked
        };
        localStorage.setItem('fastSlowConfig', JSON.stringify(this.current));
        return this.current;
    },
    getApiKey(type) {
        const key = type === 'fast' ? this.current.fastApiKey : this.current.slowApiKey;
        return key || null;
    },
    getBaseUrl(type) {
        return type === 'fast' ? (this.current.fastBaseUrl || this.defaults.fastBaseUrl) : (this.current.slowBaseUrl || this.defaults.slowBaseUrl);
    },
    getModelInfo(modelId) { return this.models[modelId] || null; },
    calculateCost(modelId, inputTokens, outputTokens) {
        const info = this.getModelInfo(modelId);
        if (!info) return 0;
        return (inputTokens * info.inputCost) + (outputTokens * info.outputCost);
    }
};
window.Config = Config;
