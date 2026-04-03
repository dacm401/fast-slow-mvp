// 主应用模块
const App = {
    isProcessing: false,
    init() {
        console.log('Fast-Slow AI initializing...');
        
        // 初始化各模块
        Config.init();
        Memory.init();
        UI.init();
        
        // 设置初始记忆
        Memory.setPersona(Config.current.personaText);
        
        // 更新统计
        UI.updateStats(Memory.getStats());
        
        console.log('Fast-Slow AI ready!');
        UI.showToast('欢迎使用 Fast-Slow AI', 'success');
    },
    async handleSend() {
        if (this.isProcessing) return;
        
        const userMessage = UI.elements.userInput.value.trim();
        if (!userMessage) return;
        
        this.isProcessing = true;
        UI.setInputEnabled(false);
        UI.setStatus('thinking');
        
        // 清空输入框
        UI.elements.userInput.value = '';
        UI.elements.userInput.style.height = 'auto';
        
        try {
            // 添加用户消息
            UI.addMessage('user', userMessage);
            Memory.addMessage('user', userMessage, 'fast');
            
            // 显示思考中
            UI.showTyping(true, '快模型处理中...');
            
            // 调用路由
            const result = await Router.route(userMessage);
            
            // 隐藏思考指示器
            UI.showTyping(false);
            
            // 添加AI回复
            const meta = {
                modelType: result.delegated ? 'slow' : 'fast',
                delegated: result.delegated,
                tokens: result.tokens.fast || result.tokens
            };
            UI.addMessage('ai', result.content, meta);
            Memory.addMessage('assistant', result.content, result.delegated ? 'slow' : 'fast');
            
            // 更新统计
            UI.updateStats(Memory.getStats());
            
        } catch (error) {
            console.error('Error:', error);
            UI.showTyping(false);
            UI.addMessage('ai', `发生错误: ${error.message}`);
            UI.showToast('处理失败: ' + error.message, 'error');
        } finally {
            this.isProcessing = false;
            UI.setInputEnabled(true);
            UI.setStatus('ready');
            UI.elements.userInput.focus();
        }
    },
    handleClear() {
        if (!confirm('确定要清空当前对话吗？')) return;
        
        Memory.clearConversation();
        UI.clearMessages();
        UI.updateStats(Memory.getStats());
        UI.showToast('对话已清空');
    }
};

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', () => {
    App.init();
});

window.App = App;
