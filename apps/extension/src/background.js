chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(['apiUrl'], (res) => {
    if (!res.apiUrl) {
      chrome.storage.local.set({ apiUrl: 'http://localhost:4000' });
    }
  });
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'API_FETCH') {
    (async () => {
      try {
        const { apiUrl, accessToken } = await chrome.storage.local.get(['apiUrl', 'accessToken']);
        if (!accessToken) {
          sendResponse({ ok: false, status: 401, error: 'Not signed in to Job Agent.' });
          return;
        }
        const base = (apiUrl || 'http://localhost:4000').replace(/\/$/, '');
        const res = await fetch(`${base}${message.path}`, {
          method: message.method || 'GET',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: message.body ? JSON.stringify(message.body) : undefined,
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          sendResponse({
            ok: false,
            status: res.status,
            error: data?.error?.message || `HTTP ${res.status}`,
          });
          return;
        }
        sendResponse({ ok: true, status: res.status, data });
      } catch (err) {
        sendResponse({ ok: false, status: 0, error: err?.message || 'Network error' });
      }
    })();
    return true;
  }
});
