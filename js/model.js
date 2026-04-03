// 模型接口模块 - 带重试和缓存
const Model = {
    // 结果缓存
    cache: new Map(),
    cacheConfig: {
        enabled: true,
        maxSize: 50,
        ttl: 5 * 60 * 1000 // 5分钟
    },
    
    // 获取缓存键
    getCacheKey(modelId, messages) {
        const msgSummary = messages.map(m => `${m.role}:${m.content.slice(0, 50)}`).join('|');
        return `${modelId}:${msgSummary}`;
    },
    
    // 获取缓存
    getCached(cacheKey) {
        if (!this.cacheConfig.enabled) return null;
        
        const cached = this.cache.get(cacheKey);
        if (!cached) return null;
        
        // 检查是否过期
        if (Date.now() - cached.timestamp > this.cacheConfig.ttl) {
            this.cache.delete(cacheKey);
            return null;
        }
        
        console.log('Cache hit:', cacheKey.slice(0, 50));
        return cached.data;
    },
    
    // 设置缓存
    setCache(cacheKey, data) {
        if (!this.cacheConfig.enabled) return;
        
        // 清理过期缓存
        if (this.cache.size >= this.cacheConfig.maxSize) {
            const oldestKey = this.cache.keys().next().value;
            this.cache.delete(oldestKey);
        }
        
        this.cache.set(cacheKey, {
            data,
            timestamp: Date.now()
        });
    },
    
    async call(modelId, messages, options = {}) {
        const modelInfo = Config.getModelInfo(modelId);
        if (!modelInfo) throw new Error(`Unknown model: ${modelId}`);
        
        // 检查缓存（仅对非后台任务缓存）
        if (!options.background) {
            const cacheKey = this.getCacheKey(modelId, messages);
            const cached = this.getCached(cacheKey);
            if (cached) {
                return { ...cached, fromCache: true };
            }
        }
        
        const apiKey = options.type === 'fast' 
            ? document.getElementById('fastApiKey')?.value 
            : document.getElementById('slowApiKey')?.value;
        
        if (!apiKey || apiKey.trim() === '') {
            return this.mockResponse(modelId, messages);
        }
        
        // 重试逻辑
        const maxRetries = options.background ? 0 : 2; // 后台任务不重试
        let lastError;
        
        for (let attempt = 0; attempt <= maxRetries; attempt++) {
            try {
                const result = await this.executeCall(modelId, messages, apiKey, modelInfo, options);
                
                // 缓存结果
                if (!options.background) {
                    const cacheKey = this.getCacheKey(modelId, messages);
                    this.setCache(cacheKey, result);
                }
                
                return result;
                
            } catch (error) {
                lastError = error;
                
                // 429/529错误 - 后台任务直接放弃
                if (options.background && (error.status === 429 || error.status === 529)) {
                    console.warn('Background task: skipping 429/529 retry');
                    throw new Error('服务繁忙，请稍后重试');
                }
                
                // 其他错误，重试
                if (attempt < maxRetries && (error.status === 429 || error.status === 529 || error.status >= 500)) {
                    console.log(`Retry ${attempt + 1}/${maxRetries} after error:`, error.message);
                    await this.delay(Math.pow(2, attempt) * 1000); // 指数退避
                    continue;
                }
                
                throw error;
            }
        }
        
        throw lastError;
    },
    
    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    },
    
async executeCall(modelId, messages, apiKey, modelInfo, options) {
        switch (modelInfo.provider) {
            case 'siliconflow':
                return await this.callSiliconFlow(modelId, messages, apiKey, options);
            case 'deepseek':
                return await this.callDeepSeek(modelId, messages, apiKey, options);
            case 'zhipu':
                return await this.callZhipu(modelId, messages, apiKey, options);
            case 'anthropic':
                return await this.callAnthropic(modelId, messages, apiKey, modelInfo.baseUrl, options);
            case 'openai':
                return await this.callOpenAI(modelId, messages, apiKey, modelInfo.baseUrl, options);
            default:
                return await this.callSiliconFlow(modelId, messages, apiKey, options);
        }
    },
    
    // 硅基流动 API
    async callSiliconFlow(modelId, messages, apiKey, options) {
        const modelInfo = Config.getModelInfo(modelId);
        const response = await fetch(`${modelInfo.baseUrl}/chat/completions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
            body: JSON.stringify({
                model: modelId,
                messages: messages,
                max_tokens: options.maxTokens || Config.current.maxTokens,
                stream: false
            })
        });
        
        if (!response.ok) {
            const error = await response.text().catch(() => 'Unknown error');
            const err = new Error(`SiliconFlow API error: ${response.status}`);
            err.status = response.status;
            err.details = error;
            throw err;
        }
        
        const data = await response.json();
        return {
            content: data.choices?.[0]?.message?.content || '',
            reasoning: data.choices?.[0]?.message?.reasoning_content, // DeepSeek R1
            tokens: { 
                input: data.usage?.prompt_tokens || 0, 
                output: data.usage?.completion_tokens || 0,
                reasoning: data.usage?.completion_tokens_details?.reasoning_tokens || 0
            }
        };
    },
    
    // DeepSeek API
    async callDeepSeek(modelId, messages, apiKey, options) {
        const response = await fetch('https://api.deepseek.com/v1/chat/completions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
            body: JSON.stringify({
                model: modelId,
                messages: messages,
                max_tokens: options.maxTokens || Config.current.maxTokens
            })
        });
        
        if (!response.ok) {
            const error = await response.text().catch(() => 'Unknown error');
            const err = new Error(`DeepSeek API error: ${response.status}`);
            err.status = response.status;
            throw err;
        }
        
        const data = await response.json();
        return {
            content: data.choices?.[0]?.message?.content || '',
            tokens: { input: data.usage?.prompt_tokens || 0, output: data.usage?.completion_tokens || 0 }
        };
    },
    
    // 智谱AI API
    async callZhipu(modelId, messages, apiKey, options) {
        const response = await fetch('https://open.bigmodel.cn/api/paas/v4/chat/completions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
            body: JSON.stringify({
                model: modelId,
                messages: messages,
                max_tokens: options.maxTokens || Config.current.maxTokens
            })
        });
        
        if (!response.ok) {
            const err = new Error(`Zhipu API error: ${response.status}`);
            err.status = response.status;
            throw err;
        }
        
        const data = await response.json();
        return {
            content: data.choices?.[0]?.message?.content || '',
            tokens: { input: data.usage?.prompt_tokens || 0, output: data.usage?.completion_tokens || 0 }
        };
    },
    
    // Anthropic API
    async callAnthropic(modelId, messages, apiKey, baseUrl, options) {
        const systemPrompt = messages.find(m => m.role === 'system')?.content || '';
        const conversationMessages = messages.filter(m => m.role !== 'system');
        
        const modelMap = { 
            'claude-haiku': 'claude-haiku-3-5-20250214', 
            'claude-sonnet': 'claude-sonnet-4-20250514', 
            'claude-opus': 'claude-opus-4-20250514' 
        };
        
        const response = await fetch(`${baseUrl}/messages`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': apiKey,
                'anthropic-version': '2023-06-01',
                'anthropic-dangerous-direct-browser-access': 'true'
            },
            body: JSON.stringify({
                model: modelMap[modelId] || modelId,
                max_tokens: options.maxTokens || Config.current.maxTokens,
                system: systemPrompt,
                messages: conversationMessages.map(m => ({ role: m.role, content: m.content }))
            })
        });
        
        if (!response.ok) {
            const err = new Error(`Anthropic API error: ${response.status}`);
            err.status = response.status;
            throw err;
        }
        
        const data = await response.json();
        return { 
            content: data.content?.[0]?.text || '', 
            tokens: { input: data.usage?.input_tokens || 0, output: data.usage?.output_tokens || 0 } 
        };
    },
    
    // OpenAI API
    async callOpenAI(modelId, messages, apiKey, baseUrl, options) {
        const response = await fetch(`${baseUrl}/chat/completions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
            body: JSON.stringify({ 
                model: modelId, 
                messages: messages, 
                max_tokens: options.maxTokens || Config.current.maxTokens 
            })
        });
        
        if (!response.ok) {
            const err = new Error(`OpenAI API error: ${response.status}`);
            err.status = response.status;
            throw err;
        }
        
        const data = await response.json();
        return { 
            content: data.choices?.[0]?.message?.content || '', 
            tokens: { input: data.usage?.prompt_tokens || 0, output: data.usage?.completion_tokens || 0 } 
        };
    },
    
    // 模拟响应
    mockResponse(modelId, messages) {
        const modelName = Config.getModelInfo(modelId)?.name || modelId;
        return {
            content: `【${modelName}】模拟回复。请配置API Key以获取真实响应。\n\n推荐使用硅基流动(https://cloud.siliconflow.cn)，注册送2000万Tokens免费用！`,
            tokens: { input: 100, output: 50 }
        };
    }
};
window.Model = Model;
