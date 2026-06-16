/**
 * BigQuery Release Hub - Frontend Logic
 * Implements state management, search/filtering, theme toggling, and the Tweet Builder.
 */

document.addEventListener('DOMContentLoaded', () => {
    // === App State ===
    let state = {
        releaseNotes: [],
        filterType: 'all',
        searchQuery: '',
        selectedNote: null,
        theme: localStorage.getItem('theme') || 'dark'
    };

    // === DOM Elements ===
    const elements = {
        body: document.body,
        themeToggle: document.getElementById('theme-toggle'),
        refreshBtn: document.getElementById('refresh-btn'),
        lastUpdated: document.getElementById('last-updated'),
        activeCount: document.getElementById('active-count'),
        searchInput: document.getElementById('search-input'),
        searchClear: document.getElementById('search-clear'),
        filterTabs: document.querySelectorAll('.filter-tab'),
        notesGrid: document.getElementById('notes-grid'),
        loadingState: document.getElementById('loading-state'),
        errorState: document.getElementById('error-state'),
        errorMessage: document.getElementById('error-message'),
        emptyState: document.getElementById('empty-state'),
        retryBtn: document.getElementById('retry-btn'),
        
        // Modal elements
        tweetModal: document.getElementById('tweet-modal'),
        closeModal: document.getElementById('close-modal'),
        tweetRefBadge: document.getElementById('tweet-ref-badge'),
        tweetRefDate: document.getElementById('tweet-ref-date'),
        tweetRefText: document.getElementById('tweet-ref-text'),
        tweetTextarea: document.getElementById('tweet-textarea'),
        charCounter: document.getElementById('char-counter'),
        hashtagButtons: document.querySelectorAll('.hashtag-btn'),
        copyTweetBtn: document.getElementById('copy-tweet-btn'),
        sendTweetBtn: document.getElementById('send-tweet-btn'),
        
        // Toast
        toast: document.getElementById('toast'),
        toastIcon: document.getElementById('toast-icon'),
        toastMessage: document.getElementById('toast-message')
    };

    // ==========================================================================
    // Theme Management
    // ==========================================================================
    function initTheme() {
        if (state.theme === 'light') {
            elements.body.classList.remove('dark-theme');
            elements.body.classList.add('light-theme');
        } else {
            elements.body.classList.remove('light-theme');
            elements.body.classList.add('dark-theme');
        }
    }

    elements.themeToggle.addEventListener('click', () => {
        if (elements.body.classList.contains('dark-theme')) {
            elements.body.classList.remove('dark-theme');
            elements.body.classList.add('light-theme');
            state.theme = 'light';
        } else {
            elements.body.classList.remove('light-theme');
            elements.body.classList.add('dark-theme');
            state.theme = 'dark';
        }
        localStorage.setItem('theme', state.theme);
    });

    // ==========================================================================
    // Fetch and Load Data
    // ==========================================================================
    async function loadReleaseNotes(forceRefresh = false) {
        // Toggle loader states
        showState('loading');
        elements.refreshBtn.classList.add('loading');
        elements.refreshBtn.disabled = true;

        try {
            const url = `/api/release-notes${forceRefresh ? '?refresh=true' : ''}`;
            const response = await fetch(url);
            
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const result = await response.json();
            
            if (result.success) {
                state.releaseNotes = result.data;
                elements.lastUpdated.textContent = result.last_updated;
                renderFeed();
                showState('grid');
                
                if (forceRefresh) {
                    showToast('Feed refreshed successfully!', 'check');
                }
            } else {
                throw new Error(result.error || 'Failed to fetch release notes.');
            }
        } catch (error) {
            console.error('Error fetching release notes:', error);
            elements.errorMessage.textContent = error.message || 'Could not fetch updates from the feed source.';
            showState('error');
        } finally {
            elements.refreshBtn.classList.remove('loading');
            elements.refreshBtn.disabled = false;
        }
    }

    // Toggle main content sections
    function showState(currentState) {
        elements.loadingState.style.display = currentState === 'loading' ? 'flex' : 'none';
        elements.errorState.style.display = currentState === 'error' ? 'flex' : 'none';
        elements.emptyState.style.display = currentState === 'empty' ? 'flex' : 'none';
        elements.notesGrid.style.display = currentState === 'grid' ? 'grid' : 'none';
    }

    // ==========================================================================
    // Search, Filter & Render Core
    // ==========================================================================
    function getFilteredNotes() {
        return state.releaseNotes.filter(note => {
            // 1. Type Filter
            const matchesType = state.filterType === 'all' || 
                               note.type.toLowerCase() === state.filterType.toLowerCase();
            
            if (!matchesType) return false;
            
            // 2. Search Query Filter
            if (!state.searchQuery) return true;
            
            const query = state.searchQuery.toLowerCase();
            return (
                note.date.toLowerCase().includes(query) ||
                note.type.toLowerCase().includes(query) ||
                note.text.toLowerCase().includes(query)
            );
        });
    }

    function renderFeed() {
        const filtered = getFilteredNotes();
        elements.activeCount.textContent = filtered.length;
        elements.notesGrid.innerHTML = '';

        if (filtered.length === 0) {
            showState('empty');
            return;
        }

        showState('grid');

        // Create document fragment for performant DOM updates
        const fragment = document.createDocumentFragment();

        filtered.forEach((note, index) => {
            const card = document.createElement('article');
            card.className = 'release-card';
            // Stagger animation load times slightly for a premium feel
            card.style.animationDelay = `${Math.min(index * 0.05, 0.8)}s`;

            const typeClass = getBadgeClass(note.type);

            card.innerHTML = `
                <div class="card-header">
                    <span class="badge ${typeClass}">${escapeHtml(note.type)}</span>
                    <time class="card-date">${escapeHtml(note.date)}</time>
                </div>
                <div class="card-body">
                    ${note.html}
                </div>
                <div class="card-footer">
                    <a href="${escapeHtml(note.link)}" target="_blank" rel="noopener noreferrer" class="btn-card-action">
                        <i class="fa-solid fa-arrow-up-right-from-square"></i> Docs Link
                    </a>
                    <button class="btn-card-action btn-tweet-action" data-index="${index}">
                        <i class="fa-brands fa-x-twitter"></i> Tweet
                    </button>
                </div>
            `;

            // Setup event handler for the Tweet button on this card
            const tweetBtn = card.querySelector('.btn-tweet-action');
            tweetBtn.addEventListener('click', () => {
                openTweetModal(note);
            });

            fragment.appendChild(card);
        });

        elements.notesGrid.appendChild(fragment);
    }

    function getBadgeClass(type) {
        const cleanType = type.toLowerCase();
        if (cleanType.includes('feature')) return 'badge-feature';
        if (cleanType.includes('issue')) return 'badge-issue';
        if (cleanType.includes('change')) return 'badge-change';
        if (cleanType.includes('announcement')) return 'badge-announcement';
        return 'badge-general';
    }

    // ==========================================================================
    // Interactive Controls Event Listeners
    // ==========================================================================
    
    // Search input typing handler
    elements.searchInput.addEventListener('input', (e) => {
        state.searchQuery = e.target.value.trim();
        elements.searchClear.style.display = state.searchQuery ? 'block' : 'none';
        renderFeed();
    });

    // Clear search query
    elements.searchClear.addEventListener('click', () => {
        elements.searchInput.value = '';
        state.searchQuery = '';
        elements.searchClear.style.display = 'none';
        elements.searchInput.focus();
        renderFeed();
    });

    // Category Tabs switching handler
    elements.filterTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            elements.filterTabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            state.filterType = tab.dataset.type;
            renderFeed();
        });
    });

    // Refresh controls
    elements.refreshBtn.addEventListener('click', () => loadReleaseNotes(true));
    elements.retryBtn.addEventListener('click', () => loadReleaseNotes(true));

    // ==========================================================================
    // Tweet Builder Modal & Social Compiling
    // ==========================================================================
    
    function openTweetModal(note) {
        state.selectedNote = note;
        
        // Render Reference Context in Modal
        elements.tweetRefBadge.className = `badge ${getBadgeClass(note.type)}`;
        elements.tweetRefBadge.textContent = note.type;
        elements.tweetRefDate.textContent = note.date;
        elements.tweetRefText.textContent = note.text;
        
        // Generate initial Tweet message
        // Max tweet: 280. We need to leave space for hashtags, margins, and the link.
        // Links count as 23 characters on Twitter/X.
        const hashTags = "#BigQuery #GoogleCloud";
        const link = note.link || "https://cloud.google.com/bigquery";
        
        // Base template structure: "BigQuery Release (Date) [Type]: Text Link #BigQuery #GoogleCloud"
        const prefix = `BigQuery Release (${note.date}) [${note.type}]: `;
        const suffix = `\n\n${link} ${hashTags}`;
        
        // Max length available for description text
        const maxTextLen = 280 - prefix.length - suffix.length;
        
        let contentText = note.text;
        if (contentText.length > maxTextLen) {
            contentText = contentText.substring(0, maxTextLen - 3) + '...';
        }
        
        elements.tweetTextarea.value = `${prefix}${contentText}${suffix}`;
        updateCharCounter();
        
        // Display Modal
        elements.tweetModal.style.display = 'flex';
        elements.tweetTextarea.focus();
        
        // Select text up to suffix to make edits easier
        elements.tweetTextarea.setSelectionRange(prefix.length, prefix.length + contentText.length);
    }

    function closeTweetModal() {
        elements.tweetModal.style.display = 'none';
        state.selectedNote = null;
    }

    elements.closeModal.addEventListener('click', closeTweetModal);
    
    // Close modal when clicking on the overlay backdrop
    elements.tweetModal.addEventListener('click', (e) => {
        if (e.target === elements.tweetModal) {
            closeTweetModal();
        }
    });

    // Keypress listener to update character count dynamically
    elements.tweetTextarea.addEventListener('input', updateCharCounter);

    function updateCharCounter() {
        const text = elements.tweetTextarea.value;
        const length = text.length;
        
        elements.charCounter.textContent = `${length} / 280`;
        
        // Dynamic Warning Colors
        if (length > 280) {
            elements.charCounter.className = 'char-counter error';
            elements.sendTweetBtn.disabled = true;
        } else if (length > 250) {
            elements.charCounter.className = 'char-counter warning';
            elements.sendTweetBtn.disabled = false;
        } else {
            elements.charCounter.className = 'char-counter';
            elements.sendTweetBtn.disabled = false;
        }
    }

    // Hashtag shortcuts handler
    elements.hashtagButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const tag = btn.dataset.tag;
            const currentText = elements.tweetTextarea.value;
            
            // Check if tag is already present in text
            if (currentText.includes(tag)) {
                showToast(`Tag ${tag} is already added!`, 'info');
                return;
            }
            
            // Append the tag cleanly
            if (currentText.endsWith(' ') || currentText.endsWith('\n')) {
                elements.tweetTextarea.value = currentText + tag;
            } else {
                elements.tweetTextarea.value = currentText + ' ' + tag;
            }
            
            updateCharCounter();
            elements.tweetTextarea.focus();
        });
    });

    // Copy to clipboard action
    elements.copyTweetBtn.addEventListener('click', async () => {
        const text = elements.tweetTextarea.value;
        try {
            await navigator.clipboard.writeText(text);
            showToast('Tweet copied to clipboard!', 'check');
        } catch (err) {
            console.error('Failed to copy text: ', err);
            showToast('Failed to copy to clipboard', 'exclamation', true);
        }
    });

    // Redirect to Twitter Web Intent API
    elements.sendTweetBtn.addEventListener('click', () => {
        const text = elements.tweetTextarea.value;
        if (text.length > 280) {
            showToast('Tweet exceeds 280 characters!', 'exclamation', true);
            return;
        }
        
        const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(twitterUrl, '_blank', 'noopener,noreferrer');
        closeTweetModal();
        showToast('Redirected to Twitter/X!', 'check');
    });

    // ==========================================================================
    // Toast Notification System
    // ==========================================================================
    let toastTimeout;
    function showToast(message, iconName, isError = false) {
        clearTimeout(toastTimeout);
        
        elements.toastMessage.textContent = message;
        elements.toastIcon.className = `fa-solid fa-${iconName} toast-icon`;
        
        if (isError) {
            elements.toast.classList.add('error');
        } else {
            elements.toast.classList.remove('error');
        }
        
        elements.toast.style.display = 'flex';
        // Trigger reflow for CSS animation
        elements.toast.offsetHeight; 
        elements.toast.classList.add('show');
        
        toastTimeout = setTimeout(() => {
            elements.toast.classList.remove('show');
            setTimeout(() => {
                elements.toast.style.display = 'none';
            }, 300); // Wait for transition fade out to finish
        }, 3000);
    }

    // Helper to escape HTML characters in dynamic text
    function escapeHtml(text) {
        if (!text) return '';
        const map = {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        };
        return text.replace(/[&<>"']/g, m => map[m]);
    }

    // === Initialization Run ===
    initTheme();
    loadReleaseNotes();
});
