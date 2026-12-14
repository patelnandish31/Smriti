// Smriti Universal Content Extractor
// Works on ANY website - extracts all visible text

(function() {
  window.smritiExtract = {
    extract: function() {
      const url = window.location.href;
      const title = document.title;
      
      // Detect source from URL
      let source = 'web';
      if (url.includes('chatgpt.com') || url.includes('chat.openai.com')) source = 'chatgpt';
      else if (url.includes('claude.ai') || url.includes('console.anthropic.com')) source = 'claude';
      else if (url.includes('gemini.google.com') || url.includes('aistudio.google.com')) source = 'gemini';
      else if (url.includes('x.com') || url.includes('twitter.com')) source = 'x';
      else if (url.includes('youtube.com')) source = 'youtube';
      else if (url.includes('gmail.com') || url.includes('mail.google.com')) source = 'email';
      
      // Extract ALL text from the page
      let content = '';
      
      // Method 1: Get all text from body (most reliable)
      if (document.body) {
        content = document.body.innerText;
      }
      
      // Clean up: remove extra whitespace, tabs, newlines.
      const cleanText = (text) => (text || '')
        .replace(/\t/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .replace(/ {2,}/g, ' ')
        .trim();
      content = cleanText(content);

      // ChatGPT (and several compatible chat UIs) expose turn roles in the
      // DOM. Prefer this compact transcript for summaries/search while still
      // preserving the complete rendered page text in metadata as raw backup.
      const messages = Array.from(document.querySelectorAll('[data-message-author-role]'))
        .map((node) => ({
          role: node.getAttribute('data-message-author-role') || 'unknown',
          content: cleanText(node.innerText)
        }))
        .filter((message) => message.content);
      const isConversation = messages.length >= 2;
      if (isConversation) {
        content = messages.map((message) => `${message.role}: ${message.content}`).join('\n\n');
      }
      
      // Keep the original page data local to this saved memory. The backend uses
      // this payload for summary/tag generation and stores it in `raw_data`.
      content = content.substring(0, 15000);
      
      return {
        type: 'article',
        source: source,
        url: url,
        title: title || 'Web Page',
        content: content,
        metadata: {
          captured_at: new Date().toISOString(),
          language: document.documentElement.lang || null,
          extraction_method: isConversation ? 'role_transcript' : 'visible_page_text',
          messages: isConversation ? messages : undefined,
          raw_page_text: isConversation ? document.body.innerText.substring(0, 15000) : undefined
        }
      };
    }
  };
  
  // The popup may inject this script into an already-open tab. Keep just one
  // message listener when the user saves more than once from that tab.
  if (!window.__smritiListenerInstalled) {
    window.__smritiListenerInstalled = true;
    chrome.runtime.onMessage.addListener(function(request, sender, sendResponse) {
      if (request.action === "extract") {
        try {
          const data = window.smritiExtract.extract();
          sendResponse({ success: true, data: data });
        } catch (err) {
          sendResponse({ success: false, error: err.message });
        }
      }
    });
  }
})();
