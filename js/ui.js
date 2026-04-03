// UI渲染模块
const UI = {
    elements: {},
    init() {
        this.elements = {
            sidebar: document.getElementById('sidebar'),
            mainContent: document.getElementById('mainContent'),
            chatContainer: document.getElementById('chatContainer'),
            userInput: document.getElementById('userInput'),
            sendBtn: document.getElementById('sendBtn'),
            clearBtn: document.getElementById('clearBtn'),
            typingIndicator: document.getElementById('typingIndicator'),
            typingText: document.getElementById('typingText'),
            delegateIndicator: document.getElementById('delegateIndicator'),
            statusIndicator: document.getElementById('statusIndicator'),
            toast: document.getElementById('toast'),
            conversationCount: document.getElementById('conversationCount'),
            conversationTokens: document.getElementById('conversationTokens'),
            fastCallCount: document.getElementById('fastCallCount'),
            slowCallCount: document.getElementById('slowCallCount'),
            totalTokens: document.getElementById('totalTokens'),
            estimatedCost: document.getElementById('estimatedCost')
        };
        this.bindEvents();
    },
    bindEvents() {
        // 发送按钮
        this.elements.sendBtn.addEventListener('click', () => App.handleSend());
        
        // 输入框回车发送
        this.elements.userInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                App.handleSend();
            }
        });
        
        // 自动调整输入框高度
        this.elements.userInput.addEventListener('input', () => {
            this.elements.userInput.style.height = 'auto';
            this.elements.userInput.style.height = Math.min(this.elements.userInput.scrollHeight, 200) + 'px';
        });
        
        // 清空按钮
        this.elements.clearBtn.addEventListener('click', () => App.handleClear());
        
        // 侧边栏切换
        document.getElementById('toggleSidebar').addEventListener('click', () => this.toggleSidebar());
        document.getElementById('expandSidebar').addEventListener('click', () => this.toggleSidebar());
        
        // 保存配置
        document.getElementById('saveConfig').addEventListener('click', () => {
            Config.save();
            Memory.setPersona(document.getElementById('personaText').value);
            this.showToast('配置已保存', 'success');
        });
        
        // 清空长期记忆
        document.getElementById('clearLongTerm').addEventListener('click', () => {
            Memory.clearLongTerm();
            this.showToast('长期记忆已清空', 'success');
        });

        // 调试面板 - 显示/隐藏
        document.getElementById('debugPanel').style.display = 'block';

        // 查看对话历史
        document.getElementById('toggleConversationLog').addEventListener('click', () => {
            const content = document.getElementById('debugContent');
            if (content.style.display === 'none') {
                const history = Memory.getConversationContext();
                let html = '<h4>📜 对话历史 (共' + history.length + '条)</h4>';
                history.forEach((msg, i) => {
                    html += `<div class="item"><span class="label">${i+1}. [${msg.role}]</span><span class="value">${this.escapeHtml(msg.content.slice(0, 100))}${msg.content.length > 100 ? '...' : ''}</span></div>`;
                });
                if (history.length === 0) html += '<div class="item">暂无对话</div>';
                content.innerHTML = html;
                content.style.display = 'block';
            } else {
                content.style.display = 'none';
            }
        });

        // 查看摘要
        document.getElementById('toggleSummary').addEventListener('click', () => {
            const content = document.getElementById('debugContent');
            const summary = Memory.stores.summary || localStorage.getItem('fastSlowSummary');
            if (content.style.display === 'none') {
                let html = '<h4>📝 对话摘要</h4>';
                html += `<div class="item"><span class="value">${this.escapeHtml(summary || '暂无摘要')}</span></div>`;
                content.innerHTML = html;
                content.style.display = 'block';
            } else {
                content.style.display = 'none';
            }
        });

        // 查看长期记忆
        document.getElementById('toggleMemory').addEventListener('click', () => {
            const content = document.getElementById('debugContent');
            if (content.style.display === 'none') {
                const longTerm = Memory.stores.longTerm;
                let html = '<h4>💾 长期记忆 (共' + longTerm.length + '条)</h4>';
                longTerm.slice(-20).reverse().forEach((mem, i) => {
                    html += `<div class="item"><span class="label">${i+1}.</span><span class="value">${this.escapeHtml(JSON.stringify(mem).slice(0, 150))}</span></div>`;
                });
                if (longTerm.length === 0) html += '<div class="item">暂无长期记忆</div>';
                content.innerHTML = html;
                content.style.display = 'block';
            } else {
                content.style.display = 'none';
            }
        });

        // 清空所有数据
        document.getElementById('clearAllData').addEventListener('click', () => {
            if (confirm('确定清空所有数据？包括对话历史、摘要、长期记忆')) {
                Memory.clearConversation();
                Memory.clearLongTerm();
                Model.cache.clear();
                this.clearMessages();
                this.updateStats(Memory.getStats());
                document.getElementById('debugContent').innerHTML = '';
                this.showToast('所有数据已清空', 'success');
            }
        });
    },
    toggleSidebar() {
        this.elements.sidebar.classList.toggle('collapsed');
        this.elements.sidebar.classList.toggle('expanded');
    },
    showTyping(show, text = '快模型思考中...') {
        this.elements.typingIndicator.style.display = show ? 'flex' : 'none';
        this.elements.typingText.textContent = text;
    },
    showDelegateIndicator(show) {
        this.elements.delegateIndicator.style.display = show ? 'block' : 'none';
        if (show) {
            this.elements.statusIndicator.textContent = '● 委托中';
            this.elements.statusIndicator.className = 'status-indicator delegating';
        } else {
            this.elements.statusIndicator.textContent = '● 就绪';
            this.elements.statusIndicator.className = 'status-indicator ready';
        }
    },
    setStatus(status) {
        const statusMap = {
            ready: { text: '● 就绪', class: 'ready' },
            thinking: { text: '● 思考中', class: 'thinking' },
            delegating: { text: '● 委托中', class: 'delegating' }
        };
        const s = statusMap[status] || statusMap.ready;
        this.elements.statusIndicator.textContent = s.text;
        this.elements.statusIndicator.className = `status-indicator ${s.class}`;
    },
    // 追加委托结果消息（非阻塞模式）
    appendDelegatedMessage(content, tokens) {
        const messageEl = document.createElement('div');
        messageEl.className = 'message ai delegated-result';
        
        const metaHtml = `
            <div class="message-meta">
                <span class="model-badge slow">🔄 慢模型补充</span>
                ${Config.current.showTokenStats && tokens ? `<span class="token-info">${tokens.input + tokens.output} tokens</span>` : ''}
            </div>
        `;
        
        messageEl.innerHTML = `
            ${metaHtml}
            <div class="message-content">${this.escapeHtml(content)}</div>
        `;
        
        this.elements.chatContainer.appendChild(messageEl);
        this.scrollToBottom();
        return messageEl;
    },
    addMessage(role, content, meta = {}) {
        // 移除欢迎消息
        const welcome = this.elements.chatContainer.querySelector('.welcome-message');
        if (welcome) welcome.remove();
        
        const messageEl = document.createElement('div');
        messageEl.className = `message ${role}`;
        
        let metaHtml = '';
        if (role === 'ai' && meta.modelType) {
            const badgeClass = meta.modelType === 'fast' ? 'fast' : 'slow';
            const badgeText = meta.modelType === 'fast' ? '快模型' : '慢模型';
            metaHtml = `
                <div class="message-meta">
                    <span class="model-badge ${badgeClass}">${badgeText}</span>
                    ${meta.delegated ? '<span style="color: var(--slow-color);">🔄 已委托</span>' : ''}
                    ${Config.current.showTokenStats && meta.tokens ? `<span class="token-info">${meta.tokens.input + meta.tokens.output} tokens</span>` : ''}
                </div>
            `;
        }
        
        messageEl.innerHTML = `
            ${metaHtml}
            <div class="message-content">${this.escapeHtml(content)}</div>
        `;
        
        this.elements.chatContainer.appendChild(messageEl);
        this.scrollToBottom();
        return messageEl;
    },
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML.replace(/\n/g, '<br>');
    },
    scrollToBottom() {
        this.elements.chatContainer.scrollTop = this.elements.chatContainer.scrollHeight;
    },
    updateStats(stats) {
        this.elements.conversationCount.textContent = stats.conversationCount;
        this.elements.conversationTokens.textContent = stats.conversationTokens;
        this.elements.fastCallCount.textContent = stats.fastCalls;
        this.elements.slowCallCount.textContent = stats.slowCalls;
        this.elements.totalTokens.textContent = stats.totalTokens;
        
        // 计算成本
        const stats_data = Memory.getStats();
        let totalCost = 0;
        // 简化成本计算
        totalCost = stats_data.totalTokens * 0.0001;
        this.elements.estimatedCost.textContent = '$' + totalCost.toFixed(4);
    },
    clearMessages() {
        this.elements.chatContainer.innerHTML = `
            <div class="welcome-message">
                <h2>👋 对话已清空</h2>
                <p>开始新的对话吧！</p>
            </div>
        `;
    },
    showToast(message, type = 'info') {
        this.elements.toast.textContent = message;
        this.elements.toast.className = `toast ${type} show`;
        setTimeout(() => {
            this.elements.toast.classList.remove('show');
        }, 3000);
    },
    setInputEnabled(enabled) {
        this.elements.userInput.disabled = !enabled;
        this.elements.sendBtn.disabled = !enabled;
    },

    // 显示调试信息
    showDebugInfo(type) {
        const content = document.getElementById('debugContent');
        let html = '';

        switch(type) {
            case 'history':
                const history = Memory.getConversationContext();
                html = '<h4>📜 对话历史 (共' + history.length + '条)</h4>';
                history.forEach((msg, i) => {
                    html += `<div class="item"><span class="label">${i+1}. [${msg.role}]</span><span class="value">${this.escapeHtml(msg.content.slice(0, 100))}${msg.content.length > 100 ? '...' : ''}</span></div>`;
                });
                break;
            case 'summary':
                const summary = Memory.stores.summary || localStorage.getItem('fastSlowSummary');
                html = '<h4>📝 对话摘要</h4>';
                html += `<div class="item"><span class="value">${this.escapeHtml(summary || '暂无摘要')}</span></div>`;
                break;
            case 'memory':
                const longTerm = Memory.stores.longTerm;
                html = '<h4>💾 长期记忆 (共' + longTerm.length + '条)</h4>';
                longTerm.slice(-20).reverse().forEach((mem, i) => {
                    html += `<div class="item"><span class="label">${i+1}.</span><span class="value">${this.escapeHtml(JSON.stringify(mem).slice(0, 150))}</span></div>`;
                });
                break;
        }

        content.innerHTML = html;
        content.style.display = 'block';
    }
};
window.UI = UI;
