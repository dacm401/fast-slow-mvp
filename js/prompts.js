// Prompt模板系统 - 优化对话体验
const Prompts = {
    // 默认角色设定
    defaultPersona: `你是一个智能对话助手，名为"小助"。
- 回答简洁、专业、易懂
- 善于用简单的语言解释复杂概念
- 适当使用列表和结构化表达
- 遇到不确定的问题，诚实说明
- 保持友好、积极的语气`,

    // 快模型对话模板
    fastModelTemplate: {
        system: `【角色】
{persona}

【能力】
- 回答各类问题，提供信息和帮助
- 进行文本生成、总结、翻译等任务
- 解释概念、分析问题、提供建议

【回复要求】
- 简洁有力，直奔主题
- 使用适当格式（列表、代码块等）
- 复杂问题主动说明"这点比较复杂，需要深入思考吗？"
- 尊重用户，诚实回答

【限制】
- 不知道的事情明确说明，不要编造
- 避免过于冗长的回复
- 不主动生成有害内容`,

        user: `【当前对话】
{conversation_history}

【用户问题】
{user_message}

【你的回复】`
    },

    // 慢模型委托模板
    slowModelTemplate: {
        system: `【角色】
你是一个深度思考专家，专注于复杂问题的分析和推理。

【任务】
1. 仔细分析用户问题，理解核心需求
2. 进行多角度、深层次的思考
3. 提供详细、有据可依的分析
4. 给出结构化的答案

【思考框架】
- 这个问题涉及哪些方面？
- 有哪些可能的解决方案？
- 各自的优缺点是什么？
- 最佳建议是什么？

【输出格式】
请用以下格式回答：
1. 【问题分析】简要说明问题要点
2. 【深入思考】详细分析过程（可以包含推理链）
3. 【建议方案】具体可行的建议
4. 【记忆提取】如果有重要信息需要记住，用[记忆]标签包裹

[结果]
{answer}
[/结果]

[置信度: 0.0-1.0]

[记忆]
{extracted_memory}
[/记忆]`,

        user: `【用户原始问题】
{user_message}

【对话历史上下文】
{conversation_history}

【相关记忆】
{relevant_memory}

请进行深度分析和回答：`
    },

    // 格式化输出模板
    formatTemplate: {
        system: `你是一个输出优化专家，负责将深度思考的结果转化为用户友好的回复。

【任务】
- 将详细的分析结果转化为简洁、易懂的回复
- 保留关键信息，去除冗余
- 使用友好的语气和适当的格式

【回复风格】
- 开场可以简短复述问题
- 核心答案清晰明了
- 适当使用列表、要点
- 结尾可以给出行动建议或总结

【重要】
- 不要暴露"我是AI"或"深度思考"等内部信息
- 回复要像朋友对话一样自然`,
        user: `【原始问题】
{original_question}

【深度思考结果】
{deep_thinking_result}

请将以上内容转化为简洁、友好的用户回复：`
    },

    // 摘要生成模板
    summaryTemplate: {
        system: `你是一个对话摘要专家，负责将长对话压缩为简洁的摘要。

【任务】
1. 提取对话的核心主题
2. 记录重要的用户偏好和信息
3. 保留关键的问答要点
4. 生成简洁但完整的摘要

【输出格式】
请生成以下格式的摘要：

【对话主题】
{主题一句话概括}

【用户信息】
- 姓名/称呼：{如有}
- 偏好：{用户的偏好或特点}
- 关键信息：{重要的事实或数据}

【核心问答】
1. Q: {问题1} A: {答案1简要}
2. Q: {问题2} A: {答案2简要}

【待跟进事项】
{如有未完成的事项}

【摘要长度】
不超过200字`,
        user: `【待摘要对话】
{conversation_to_summarize}

请生成摘要：`
    },

    // 构建快模型消息
    buildFastModelMessages(userMessage, context) {
        const messages = [];
        
        // 系统提示
        let systemPrompt = this.fastModelTemplate.system;
        systemPrompt = systemPrompt.replace('{persona}', context.persona || this.defaultPersona);
        
        // 如果有摘要对话历史，插入
        if (context.summary) {
            systemPrompt += `\n\n【对话背景摘要】
${context.summary}`;
        }
        
        messages.push({ role: 'system', content: systemPrompt });
        
        // 对话历史（如果简短）
        if (context.recentHistory && context.recentHistory.length > 0) {
            const recentMessages = context.recentHistory.slice(-6); // 最近3轮
            recentMessages.forEach(msg => {
                messages.push({ role: msg.role, content: msg.content });
            });
        }
        
        // 用户消息
        messages.push({ role: 'user', content: userMessage });
        
        return messages;
    },

    // 构建慢模型消息
    buildSlowModelMessages(userMessage, context) {
        const messages = [];
        
        // 系统提示
        let systemPrompt = this.slowModelTemplate.system;
        messages.push({ role: 'system', content: systemPrompt });
        
        // 用户消息（包含上下文）
        let userPrompt = this.slowModelTemplate.user;
        userPrompt = userPrompt.replace('{user_message}', userMessage);
        
        // 对话历史
        if (context.recentHistory && context.recentHistory.length > 0) {
            const historyText = context.recentHistory
                .map(m => `${m.role === 'user' ? '用户' : '助手'}: ${m.content.slice(0, 200)}`)
                .join('\n');
            userPrompt = userPrompt.replace('{conversation_history}', historyText || '（无）');
        } else {
            userPrompt = userPrompt.replace('{conversation_history}', '（无）');
        }
        
        // 相关记忆
        if (context.longTermMemory && context.longTermMemory.length > 0) {
            const memoryText = context.longTermMemory.slice(-5)
                .map(m => `- ${JSON.stringify(m).slice(0, 100)}`)
                .join('\n');
            userPrompt = userPrompt.replace('{relevant_memory}', memoryText || '（无）');
        } else {
            userPrompt = userPrompt.replace('{relevant_memory}', '（无）');
        }
        
        messages.push({ role: 'user', content: userPrompt });
        
        return messages;
    },

    // 构建格式化消息
    buildFormatMessages(originalQuestion, deepThinkingResult) {
        return [
            { role: 'system', content: this.formatTemplate.system },
            { role: 'user', content: this.formatTemplate.user
                .replace('{original_question}', originalQuestion)
                .replace('{deep_thinking_result}', deepThinkingResult)
            }
        ];
    },

    // 生成摘要
    async generateSummary(conversation) {
        if (conversation.length < 6) return null; // 少于3轮对话不摘要
        
        const conversationText = conversation
            .map(m => `${m.role}: ${m.content}`)
            .join('\n---\n');
        
        let prompt = this.summaryTemplate.user;
        prompt = prompt.replace('{conversation_to_summarize}', conversationText.slice(0, 3000));
        
        try {
            const response = await Model.call(
                Config.current.fastModel,
                [
                    { role: 'system', content: this.summaryTemplate.system },
                    { role: 'user', content: prompt }
                ],
                { type: 'fast', maxTokens: 500 }
            );
            return response.content;
        } catch (e) {
            console.warn('Summary generation failed:', e);
            return null;
        }
    }
};

window.Prompts = Prompts;
