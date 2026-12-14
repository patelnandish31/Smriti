// Smriti Smart Capture — Gmail Email Floating Button & X/Twitter Auto-Save
(function () {
  'use strict';
  if (window.__smritiCaptureInstalled) return;
  window.__smritiCaptureInstalled = true;

  const API = 'http://127.0.0.1:18473/api/store';
  const LOGO_URL = chrome.runtime.getURL('logo.png');
  const BUTTON_BG_URL = chrome.runtime.getURL('light-button-bg.png');

  const clean = (t) => (t || '').replace(/\t/g, ' ').replace(/\n{3,}/g, '\n\n').replace(/ {2,}/g, ' ').trim();

  // ── X / Twitter ────────────────────────────────────────────────
  function isX() { return location.hostname === 'x.com' || location.hostname === 'twitter.com'; }

  function extractTweet(article) {
    const textEl = article.querySelector('[data-testid="tweetText"]');
    const authorEl = article.querySelector('a[href^="/"] span');
    const timeEl = article.querySelector('time');
    return {
      text: clean(textEl ? textEl.innerText : ''),
      author: authorEl ? authorEl.innerText.replace(/^@/, '') : '',
      time: timeEl ? timeEl.getAttribute('datetime') : null,
      href: timeEl ? timeEl.closest('a')?.getAttribute('href') : null,
    };
  }

  function tweetPayload(tw, kind) {
    return {
      url: tw.href ? 'https://x.com' + tw.href : location.href,
      title: (tw.author ? '@' + tw.author + ' — ' : '') + (kind === 'bookmark' ? 'Bookmarked post' : 'Posted'),
      content: tw.text,
      extra: { platform: 'twitter', kind: kind, author: tw.author, posted_at: tw.time },
    };
  }

  async function silentSave(payload) {
    try {
      const res = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  function showToast(message, isError) {
    if (document.getElementById('smriti-x-toast')) return;
    const toast = document.createElement('div');
    toast.id = 'smriti-x-toast';
    toast.style.cssText =
      'position:fixed;bottom:32px;right:32px;z-index:2147483647;display:flex;align-items:center;gap:8px;' +
      'padding:8px 16px 8px 10px;border-radius:9999px;cursor:default;' +
      'border:1px solid rgba(15, 23, 42, 0.14);' +
      'box-shadow:0 12px 36px rgba(0,0,0,0.16), 0 3px 10px rgba(0,0,0,0.08);' +
      'color:#0f172a;font-size:13px;font-weight:700;letter-spacing:-0.015em;' +
      'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;' +
      'transition:all 0.28s cubic-bezier(0.16, 1, 0.3, 1);opacity:0;pointer-events:none;overflow:hidden;user-select:none;';
    toast.style.backgroundColor = '#ffffff';
    toast.style.backgroundImage = 'url("' + BUTTON_BG_URL + '")';
    toast.style.backgroundPosition = 'right center';
    toast.style.backgroundSize = 'cover';
    toast.style.backgroundRepeat = 'no-repeat';
    toast.innerHTML =
      '<img src="' + BUTTON_BG_URL + '" alt="" style="position:absolute;top:0;right:0;height:100%;width:100%;object-fit:cover;object-position:left center;pointer-events:none;z-index:0;" />' +
      '<div style="position:absolute;inset:0;background:linear-gradient(90deg, #ffffff 0%, rgba(255,255,255,0.95) 25%, rgba(255,255,255,0.7) 50%, rgba(255,255,255,0.0) 100%);pointer-events:none;z-index:0;"></div>' +
      '<img src="' + LOGO_URL + '" alt="Smriti" style="width:20px;height:20px;border-radius:5px;display:block;flex-shrink:0;position:relative;z-index:1;box-shadow:0 2px 6px rgba(0,0,0,0.15);" />' +
      '<span style="position:relative;z-index:1;white-space:nowrap;">' + message + '</span>';
    document.body.appendChild(toast);
    toast.style.transform = 'translateY(20px)';
    requestAnimationFrame(() => {
      toast.style.transition = 'all 0.35s cubic-bezier(0.16, 1, 0.3, 1)';
      toast.style.opacity = '1';
      toast.style.transform = 'translateY(0)';
    });
    setTimeout(() => {
      toast.style.transition = 'all 0.35s cubic-bezier(0.16, 1, 0.3, 1)';
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(20px)';
      setTimeout(() => toast.remove(), 350);
    }, 2200);
  }

  if (isX()) {
    document.addEventListener('click', function (e) {
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;

      const bookmarkBtn = target.closest('[data-testid="bookmark"]');
      if (bookmarkBtn) {
        const article = bookmarkBtn.closest('article');
        if (article) {
          const tw = extractTweet(article);
          if (tw.text) setTimeout(async () => {
            const ok = await silentSave(tweetPayload(tw, 'bookmark'));
            showToast(ok ? 'Bookmarked to Smriti' : 'Could not reach Smriti', !ok);
          }, 400);
        }
        return;
      }

      const sendBtn = target.closest('[data-testid="tweetButton"], [data-testid="tweetButtonInline"]');
      if (sendBtn && !sendBtn.getAttribute('aria-disabled')) {
        const draft = document.querySelector('[data-testid="tweetTextarea_0"]');
        const text = clean(draft ? draft.innerText : '');
        if (text) {
          setTimeout(async () => {
            const ok = await silentSave({
              url: location.href,
              title: 'Your post',
              content: text,
              extra: { platform: 'twitter', kind: 'post', posted_at: new Date().toISOString() },
            });
            showToast(ok ? 'Post saved' : 'Could not save', !ok);
          }, 800);
        }
      }
    }, true);
  }

  // ── Gmail Integration ─────────────────────────────────────────
  function isGmail() { return location.hostname === 'mail.google.com'; }

  function currentEmail() {
    const main = document.querySelector('div[role="main"]');
    if (!main) return null;
    const subjectEl = main.querySelector('h2.hP');
    const bodyEl = main.querySelector('.ii.gt div.a3s, .ii.gt');
    const fromEl = main.querySelector('.gD span[email]');
    if (!subjectEl || !bodyEl) return null;
    const content = clean(bodyEl.innerText || '');
    if (!content) return null;
    return {
      subject: clean(subjectEl.innerText),
      from: fromEl ? fromEl.getAttribute('email') : '',
      content: content.substring(0, 15000),
    };
  }

  function mountGmailButton() {
    if (!isGmail() || document.getElementById('smriti-gmail-fab')) return;

    const fab = document.createElement('button');
    fab.id = 'smriti-gmail-fab';
    fab.setAttribute('aria-label', 'Save to Smriti');
    
    // Scenic artwork background (light-button-bg.png) on the right, white fade on
    // the left so the "Save to Smriti" label stays readable.
    fab.style.cssText =
      'position:fixed;bottom:32px;right:32px;z-index:2147483646;display:flex;align-items:center;gap:12px;' +
      'padding:12px 24px 12px 14px;border-radius:9999px;cursor:pointer;' +
      'border:1px solid rgba(15, 23, 42, 0.14);' +
      'box-shadow:0 12px 36px rgba(0, 0, 0, 0.16), 0 3px 10px rgba(0, 0, 0, 0.08);' +
      'color:#0f172a;font-size:14.5px;font-weight:700;letter-spacing:-0.015em;' +
      'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;' +
      'transition:all 0.28s cubic-bezier(0.16, 1, 0.3, 1);opacity:0;pointer-events:none;overflow:hidden;user-select:none;';
    // Longhand background props (more reliable than shorthand inside Gmail's DOM).
    fab.style.backgroundColor = '#ffffff';
    fab.style.backgroundImage = 'url("' + BUTTON_BG_URL + '")';
    fab.style.backgroundPosition = 'right center';
    fab.style.backgroundSize = 'cover';
    fab.style.backgroundRepeat = 'no-repeat';

    // Button internal layout: Left Logo (28px) + Text Label + Gradient overlay preserving right artwork visibility
    fab.innerHTML =
      '<img id="smriti-fab-bg" src="' + BUTTON_BG_URL + '" alt="" aria-hidden="true" style="position:absolute;top:0;left:0;height:100%;width:100%;object-fit:cover;object-position:left center;pointer-events:none;z-index:0;" />' +
      '<div id="smriti-fab-scenery" style="position:absolute;inset:0;background:linear-gradient(90deg, #ffffff 0%, rgba(255,255,255,0.95) 25%, rgba(255,255,255,0.7) 50%, rgba(255,255,255,0.0) 100%);pointer-events:none;z-index:0;"></div>' +
      '<img src="' + LOGO_URL + '" alt="Smriti" style="width:28px;height:28px;border-radius:7px;display:block;flex-shrink:0;position:relative;z-index:1;box-shadow:0 2px 6px rgba(0,0,0,0.15);" />' +
      '<span id="smriti-fab-text" style="position:relative;z-index:1;white-space:nowrap;">Save to Smriti</span>';

    // Hover effect
    fab.addEventListener('mouseenter', () => {
      if (!fab.dataset.saving) {
        fab.style.transform = 'translateY(-2px) scale(1.025)';
        fab.style.boxShadow = '0 16px 42px rgba(0,0,0,0.22), 0 4px 14px rgba(0,0,0,0.1)';
      }
    });
    fab.addEventListener('mouseleave', () => {
      if (!fab.dataset.saving) {
        fab.style.transform = 'none';
        fab.style.boxShadow = '0 12px 36px rgba(0, 0, 0, 0.16), 0 3px 10px rgba(0, 0, 0, 0.08)';
      }
    });

    let statusTimeout = null;

    fab.addEventListener('click', async () => {
      if (fab.dataset.saving === 'true') return;
      const mail = currentEmail();
      if (!mail) {
        showInButtonStatus(fab, '✕ Open an email first', 'error');
        return;
      }

      fab.dataset.saving = 'true';
      showInButtonStatus(fab, 'Saving email...', 'loading');

      try {
        const res = await fetch(API, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: location.href,
            title: mail.subject,
            content: 'From: ' + mail.from + '\n\n' + mail.content,
            extra: { platform: 'gmail', from: mail.from },
          }),
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        showInButtonStatus(fab, '✓ Email saved to Smriti', 'success');
      } catch (err) {
        showInButtonStatus(fab, '✕ Could not reach Smriti', 'error');
      }
    });

    // In-button status notification & dynamic size morphing
    function showInButtonStatus(btn, text, state) {
      const textEl = btn.querySelector('#smriti-fab-text');
      const sceneryEl = btn.querySelector('#smriti-fab-scenery');
      const bgImgEl = btn.querySelector('#smriti-fab-bg');
      if (statusTimeout) clearTimeout(statusTimeout);

      if (state === 'loading') {
        if (textEl) textEl.innerText = text;
        btn.style.backgroundImage = 'none';
        btn.style.backgroundColor = '#ffffff';
        if (sceneryEl) sceneryEl.style.opacity = '0';
        if (bgImgEl) bgImgEl.style.opacity = '0';
        btn.style.borderColor = 'rgba(0, 0, 0, 0.18)';
        btn.style.color = '#0f172a';
      } else if (state === 'success') {
        if (textEl) textEl.innerText = text;
        btn.style.backgroundColor = '#ffffff';

        statusTimeout = setTimeout(() => resetFab(btn), 2600);
      } else if (state === 'error') {
        if (textEl) textEl.innerText = text;
        btn.style.backgroundImage = 'none';
        btn.style.backgroundColor = '#fef2f2';
        if (sceneryEl) sceneryEl.style.opacity = '0';
        if (bgImgEl) bgImgEl.style.opacity = '0';
        btn.style.borderColor = '#fca5a5';
        btn.style.color = '#b91c1c';

        statusTimeout = setTimeout(() => resetFab(btn), 2600);
      }
    }

    function resetFab(btn) {
      delete btn.dataset.saving;
      const textEl = btn.querySelector('#smriti-fab-text');
      const sceneryEl = btn.querySelector('#smriti-fab-scenery');
      const bgImgEl = btn.querySelector('#smriti-fab-bg');
      if (textEl) textEl.innerText = 'Save to Smriti';
      btn.style.backgroundColor = '#ffffff';
      btn.style.backgroundImage = 'url("' + BUTTON_BG_URL + '")';
      btn.style.backgroundPosition = 'right center';
      btn.style.backgroundSize = 'cover';
      btn.style.backgroundRepeat = 'no-repeat';
      if (sceneryEl) sceneryEl.style.opacity = '1';
      if (bgImgEl) bgImgEl.style.opacity = '1';
      btn.style.borderColor = 'rgba(15, 23, 42, 0.14)';
      btn.style.color = '#0f172a';
    }

    document.body.appendChild(fab);

    // Show FAB only while reading an email
    setInterval(() => {
      const reading = !!currentEmail();
      fab.style.opacity = reading ? '1' : '0';
      fab.style.pointerEvents = reading ? 'auto' : 'none';
    }, 1000);
  }

  if (isGmail()) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', mountGmailButton);
    } else {
      mountGmailButton();
    }
  }
})();
