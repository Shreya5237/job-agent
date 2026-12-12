import { detectPortalConfig, PORTAL_CONFIGS } from './portals.js';

const el = (id) => document.getElementById(id);

let currentTab = null;
let currentPortal = null;
let preparedContext = null;

function showStatus(msg, type = 'info') {
  const box = el('statusMsg');
  box.textContent = msg;
  box.className = `alert ${type}`;
}

function apiCall(path, method = 'GET', body = undefined) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ type: 'API_FETCH', path, method, body }, (res) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      if (!res?.ok) {
        reject(new Error(res?.error || 'Request failed'));
        return;
      }
      resolve(res.data);
    });
  });
}

// Executed inside the active portal tab (no network access, DOM only)
function injectedExtractPage(portalConfigs, detectedPortalId) {
  const host = window.location.hostname.toLowerCase();
  const cfg =
    portalConfigs.find((p) => p.id === detectedPortalId) ||
    portalConfigs.find((p) => p.hosts.some((h) => host.includes(h)));

  const textOf = (selectors) => {
    if (!selectors) return '';
    for (const sel of selectors.split(',').map((s) => s.trim())) {
      const node = document.querySelector(sel);
      if (node && node.innerText && node.innerText.trim()) {
        return node.innerText.trim();
      }
    }
    return '';
  };

  const hasCaptcha = Boolean(
    document.querySelector(
      'iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], .g-recaptcha, .h-captcha, [id*="captcha" i]'
    )
  );

  // Extract visible job cards on search or home feed pages
  const cards = [];
  const seenUrls = new Set();

  const pushCard = (href, titleRaw, companyRaw, locationRaw, snippetRaw) => {
    if (!href || !/^https?:\/\//i.test(href)) return;
    let cleanUrl = href;
    try {
      const u = new URL(href);
      cleanUrl = `${u.origin}${u.pathname}`;
    } catch {}
    if (seenUrls.has(cleanUrl)) return;

    const titleClean = (titleRaw || '').split(/\r?\n/)[0].replace(/\s+/g, ' ').trim();
    if (!titleClean || titleClean.length < 3) return;
    seenUrls.add(cleanUrl);

    const companyClean = (companyRaw || 'Listed on Portal').replace(/\s+/g, ' ').trim();
    const locClean = (locationRaw || '').replace(/\s+/g, ' ').trim();
    const snippetClean = (snippetRaw || titleClean).replace(/\s+/g, ' ').trim();

    cards.push({
      portalName: cfg?.id || 'linkedin',
      canonicalUrl: cleanUrl,
      title: titleClean.slice(0, 200),
      companyName: companyClean.slice(0, 150) || 'Listed on Portal',
      location: locClean.slice(0, 150),
      workMode: /remote/i.test(snippetClean)
        ? 'remote'
        : /hybrid/i.test(snippetClean)
          ? 'hybrid'
          : /on-?site/i.test(snippetClean)
            ? 'onsite'
            : 'unknown',
      descriptionRaw:
        snippetClean.length >= 30
          ? snippetClean.slice(0, 8000)
          : `${titleClean} at ${companyClean} (${cleanUrl})`,
    });
  };

  if (cfg?.selectors?.card) {
    const cardEls = Array.from(document.querySelectorAll(cfg.selectors.card)).slice(0, 25);
    for (const card of cardEls) {
      const linkEl = card.matches('a[href]')
        ? card
        : card.querySelector(`a[href*="${cfg.jobUrlMatch || ''}"]`) || card.querySelector('a[href]');
      const href = linkEl?.href;
      const titleText =
        card.querySelector('h1, h2, h3, h4, [class*="title" i], strong')?.innerText?.trim() ||
        linkEl?.innerText?.trim() ||
        '';
      const companyText =
        card.querySelector('[class*="company" i], [class*="org" i], [class*="subtitle" i]')
          ?.innerText?.trim() || 'Listed on Portal';
      pushCard(href, titleText, companyText, '', card.innerText || titleText);
    }
  }

  // Universal fallback: match any visible job detail anchors matching portal jobUrlMatch
  if (cards.length === 0 && cfg?.jobUrlMatch) {
    const links = Array.from(document.querySelectorAll(`a[href*="${cfg.jobUrlMatch}"]`));
    for (const link of links) {
      if (cards.length >= 20) break;
      const rect = link.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;

      const container = link.closest('li, article, [data-job-id], div') || link.parentElement || link;
      const lines = (container.innerText || link.innerText || '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !/^(promoted|easy apply|save|hide|viewed)$/i.test(l));

      const titleText = (link.innerText || lines[0] || '').trim();
      const metaLine = lines.find((l) => l !== titleText && !l.includes(titleText)) || '';
      const metaParts = metaLine.split('·').map((s) => s.trim());
      const companyText = metaParts[0] || 'Listed on Portal';
      const locText = metaParts[1] || '';

      pushCard(link.href, titleText, companyText, locText, lines.join(' · '));
    }
  }

  // Extract current job details
  const title = textOf(cfg?.selectors?.title) || document.title.split('|')[0]?.trim() || '';
  const companyName = textOf(cfg?.selectors?.company) || 'Listed on Portal';
  const location = textOf(cfg?.selectors?.location) || '';
  const rawDesc = textOf(cfg?.selectors?.description) || document.body.innerText.slice(0, 8000);

  // Extract visible screening / form questions from open modal or form
  const questions = [];
  const formControls = document.querySelectorAll(
    'form input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="password"]), form textarea, form select, [role="dialog"] input:not([type="hidden"]):not([type="password"]), [role="dialog"] textarea, [role="dialog"] select'
  );
  for (const input of formControls) {
    const id = input.id;
    let label = '';
    if (id) {
      const lbl = document.querySelector(`label[for="${CSS.escape(id)}"]`);
      if (lbl) label = lbl.innerText.trim();
    }
    if (!label) {
      const parentLabel = input.closest('label');
      if (parentLabel) label = parentLabel.innerText.trim();
    }
    if (!label) {
      label =
        input.getAttribute('aria-label') ||
        input.getAttribute('placeholder') ||
        input.getAttribute('name') ||
        '';
    }
    label = label.replace(/\s+/g, ' ').trim();
    if (label && label.length >= 4 && !questions.includes(label)) {
      questions.push(label.slice(0, 200));
    }
  }

  return {
    portalId: cfg?.id || null,
    url: window.location.href,
    hasCaptcha,
    cards,
    currentJob: {
      portalName: cfg?.id || 'linkedin',
      canonicalUrl: window.location.href,
      title: title.slice(0, 200),
      companyName: companyName.slice(0, 150),
      location: location.slice(0, 150),
      workMode: /remote/i.test(rawDesc) ? 'remote' : /hybrid/i.test(rawDesc) ? 'hybrid' : 'unknown',
      descriptionRaw: rawDesc.slice(0, 15000),
    },
    questions: questions.slice(0, 25),
  };
}

// Executed inside the active portal tab to autofill form fields safely
function injectedAutofillForm(payload) {
  const hasCaptcha = Boolean(
    document.querySelector(
      'iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], .g-recaptcha, .h-captcha, [id*="captcha" i]'
    )
  );
  if (hasCaptcha) {
    return { pausedForCaptcha: true, filledCount: 0, needsAttention: ['CAPTCHA/anti-bot check detected. Complete manually in this tab.'] };
  }

  const setNativeValue = (element, value) => {
    const proto = Object.getPrototypeOf(element);
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor && descriptor.set) {
      descriptor.set.call(element, value);
    } else {
      element.value = value;
    }
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
    element.dispatchEvent(new Event('blur', { bubbles: true }));
  };

  const getLabel = (input) => {
    if (input.id) {
      const lbl = document.querySelector(`label[for="${CSS.escape(input.id)}"]`);
      if (lbl?.innerText) return lbl.innerText.trim();
    }
    const pLbl = input.closest('label');
    if (pLbl?.innerText) return pLbl.innerText.trim();
    return (
      input.getAttribute('aria-label') ||
      input.getAttribute('placeholder') ||
      input.getAttribute('name') ||
      ''
    ).trim();
  };

  const { profile, preferences, coverLetter, formAnswers } = payload;
  const fullName = profile.fullName || '';
  const nameParts = fullName.split(/\s+/).filter(Boolean);
  const firstName = nameParts[0] || '';
  const lastName = nameParts.slice(1).join(' ') || '';

  const controls = document.querySelectorAll(
    'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="password"]):not([type="checkbox"]):not([type="radio"]), textarea, select'
  );

  let filledCount = 0;
  const needsAttention = [];

  for (const ctrl of controls) {
    if (ctrl.disabled || ctrl.readOnly) continue;
    const rect = ctrl.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;

    const label = getLabel(ctrl);
    const key = label.toLowerCase();

    if (ctrl.type === 'file') {
      ctrl.style.outline = '2px dashed #d97706';
      needsAttention.push(`Attach resume file (${payload.resumeName || 'primary resume'})`);
      continue;
    }

    // 1. Check AI screening answers first
    const matchedAnswer = (formAnswers || []).find(
      (a) =>
        a.answer &&
        (a.question.toLowerCase() === key ||
          key.includes(a.question.toLowerCase().slice(0, 24)) ||
          a.question.toLowerCase().includes(key.slice(0, 24)))
    );
    if (matchedAnswer && matchedAnswer.answer) {
      setNativeValue(ctrl, matchedAnswer.answer);
      filledCount++;
      continue;
    }

    // 2. Standard profile/preference fields
    let valueToSet = null;
    if (/first\s*name/.test(key)) valueToSet = firstName;
    else if (/last\s*name/.test(key)) valueToSet = lastName;
    else if (/full\s*name|^name$/.test(key)) valueToSet = fullName;
    else if (/e-?mail/.test(key)) valueToSet = profile.email || '';
    else if (/phone|mobile|contact/.test(key)) valueToSet = profile.phone || '';
    else if (/linkedin/.test(key)) valueToSet = profile.linkedinUrl || '';
    else if (/github/.test(key)) valueToSet = profile.githubUrl || '';
    else if (/portfolio|website/.test(key)) valueToSet = profile.portfolioUrl || '';
    else if (/city|location|address/.test(key)) valueToSet = profile.currentLocation || '';
    else if (/notice\s*period/.test(key)) valueToSet = String(preferences.noticePeriodDays ?? 0);
    else if (/expected\s*(ctc|salary|compensation)/.test(key) && preferences.expectedSalaryInr)
      valueToSet = String(preferences.expectedSalaryInr);
    else if (/current\s*(ctc|salary)/.test(key) && preferences.minSalaryInr)
      valueToSet = String(preferences.minSalaryInr);
    else if (/cover\s*letter|why\s*should|message\s*to\s*hiring|additional\s*info/.test(key))
      valueToSet = coverLetter || '';

    if (valueToSet !== null && valueToSet !== '') {
      setNativeValue(ctrl, valueToSet);
      filledCount++;
    } else if (ctrl.required && !ctrl.value) {
      ctrl.style.outline = '2px dashed #d97706';
      needsAttention.push(label || 'Required field');
    }
  }

  return { pausedForCaptcha: false, filledCount, needsAttention };
}

async function refreshAuthUi() {
  const { apiUrl, accessToken } = await chrome.storage.local.get(['apiUrl', 'accessToken']);
  el('apiUrlInput').value = apiUrl || 'http://localhost:4000';

  if (accessToken) {
    try {
      const prof = await apiCall('/api/profile');
      el('signedOutBox').classList.add('hidden');
      el('signedInBox').classList.remove('hidden');
      el('actionsCard').classList.remove('hidden');
      el('userLabel').textContent = prof.profile?.email || 'Connected';
      return;
    } catch {
      await chrome.storage.local.remove(['accessToken']);
    }
  }

  el('signedOutBox').classList.remove('hidden');
  el('signedInBox').classList.add('hidden');
  el('actionsCard').classList.add('hidden');
}

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  currentTab = tab;
  currentPortal = tab?.url ? detectPortalConfig(tab.url) : null;

  const badge = el('portalBadge');
  if (currentPortal) {
    badge.textContent = currentPortal.name;
    badge.classList.add('active');
    el('pageSummary').textContent = `Detected ${currentPortal.name}. Using your active browser session (no passwords stored).`;
  } else {
    badge.textContent = 'Non-Portal Tab';
    el('pageSummary').textContent = 'Open one of the 16 supported job portals to scan or autofill.';
  }

  await refreshAuthUi();
}

el('syncTabBtn').addEventListener('click', async () => {
  try {
    const tabs = await chrome.tabs.query({});
    const appTab = tabs.find(
      (t) =>
        t.url &&
        (t.url.startsWith('http://localhost:3000') ||
          t.url.includes('/dashboard'))
    );
    if (!appTab) {
      showStatus('Open your Job Agent dashboard tab first, or paste a token from /dashboard/copilot.', 'error');
      return;
    }

    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: appTab.id },
      func: () => {
        const parseTokenPayload = (raw) => {
          if (!raw) return null;
          let text = raw;
          if (text.startsWith('base64-')) {
            try {
              const b64 = text.slice('base64-'.length).replace(/-/g, '+').replace(/_/g, '/');
              text = decodeURIComponent(escape(atob(b64)));
            } catch {
              try {
                text = atob(text.slice('base64-'.length));
              } catch {}
            }
          }
          try {
            const parsed = JSON.parse(text);
            if (parsed?.access_token) return parsed.access_token;
          } catch {}
          return null;
        };

        // 1. Check localStorage
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith('sb-') && k.includes('auth-token')) {
            const tok = parseTokenPayload(localStorage.getItem(k));
            if (tok) return tok;
          }
        }

        // 2. Check @supabase/ssr cookies (single or chunked .0, .1, ...)
        const cookieMap = new Map();
        for (const part of document.cookie.split(';')) {
          const idx = part.indexOf('=');
          if (idx === -1) continue;
          const name = part.slice(0, idx).trim();
          const val = decodeURIComponent(part.slice(idx + 1).trim());
          cookieMap.set(name, val);
        }

        const bases = new Set();
        for (const name of cookieMap.keys()) {
          if (name.startsWith('sb-') && name.includes('auth-token')) {
            bases.add(name.replace(/\.\d+$/, ''));
          }
        }

        for (const base of bases) {
          const direct = cookieMap.get(base);
          if (direct) {
            const tok = parseTokenPayload(direct);
            if (tok) return tok;
          }
          let combined = '';
          for (let i = 0; i < 20; i++) {
            const chunk = cookieMap.get(`${base}.${i}`);
            if (!chunk) break;
            combined += chunk;
          }
          const tok = parseTokenPayload(combined);
          if (tok) return tok;
        }

        return null;
      },
    });

    if (!result) {
      showStatus('Sign in to the dashboard tab first, or copy token from /dashboard/copilot.', 'error');
      return;
    }

    await chrome.storage.local.set({
      apiUrl: el('apiUrlInput').value.trim() || 'http://localhost:4000',
      accessToken: result,
    });
    showStatus('Synced session from dashboard tab.', 'info');
    await refreshAuthUi();
  } catch (err) {
    showStatus(err.message || 'Could not sync session from tab.', 'error');
  }
});

el('saveAuthBtn').addEventListener('click', async () => {
  const apiUrl = el('apiUrlInput').value.trim() || 'http://localhost:4000';
  const accessToken = el('tokenInput').value.trim();
  if (!accessToken) {
    showStatus('Paste your session token from /dashboard/copilot or click Sync from Dashboard Tab.', 'error');
    return;
  }
  await chrome.storage.local.set({ apiUrl, accessToken });
  await refreshAuthUi();
  showStatus('Connected to Job Agent API.', 'info');
});

el('signOutBtn').addEventListener('click', async () => {
  await chrome.storage.local.remove(['accessToken']);
  await refreshAuthUi();
  showStatus('Disconnected extension session.', 'info');
});

el('scanCardsBtn').addEventListener('click', async () => {
  if (!currentTab?.id || !currentPortal) {
    showStatus('Navigate to a supported portal search page first.', 'error');
    return;
  }
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: currentTab.id },
      func: injectedExtractPage,
      args: [PORTAL_CONFIGS, currentPortal.id],
    });

    if (!result?.cards?.length) {
      showStatus('No job cards found on this page. Open a job search listing or detail page.', 'error');
      return;
    }

    const res = await apiCall('/api/jobs/extension-import', 'POST', { jobs: result.cards });
    showStatus(
      `Captured ${result.cards.length} jobs: ${res.insertedCount} new, ${res.duplicateCount} duplicates.`,
      'info'
    );
  } catch (err) {
    showStatus(err.message || 'Failed to scan jobs.', 'error');
  }
});

el('prepareCurrentBtn').addEventListener('click', async () => {
  if (!currentTab?.id || !currentPortal) {
    showStatus('Navigate to a job posting on one of the 16 portals.', 'error');
    return;
  }
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: currentTab.id },
      func: injectedExtractPage,
      args: [PORTAL_CONFIGS, currentPortal.id],
    });

    if (result.hasCaptcha) {
      showStatus('CAPTCHA detected on page. Complete the verification in Chrome first.', 'error');
      return;
    }
    if (!result.currentJob?.title || (result.currentJob.descriptionRaw || '').length < 30) {
      showStatus('Could not extract a full job description from this page.', 'error');
      return;
    }

    const importRes = await apiCall('/api/jobs/manual-import', 'POST', result.currentJob);
    const jobId = importRes.job.id;

    const matchRes = await apiCall(`/api/matches/${jobId}/evaluate`, 'POST');
    const prepRes = await apiCall('/api/applications/prepare', 'POST', {
      jobId,
      questions: result.questions || [],
      reuseIfExists: true,
    });
    const ctx = await apiCall('/api/applications/copilot-context');

    preparedContext = {
      jobId,
      application: prepRes.application,
      context: ctx,
    };

    el('preparedBox').classList.remove('hidden');
    el('matchScoreText').textContent = `Match: ${Number(matchRes.evaluation.overallScore).toFixed(1)}% (${matchRes.evaluation.decisionTier})`;
    el('appStatusBadge').textContent = prepRes.application.status;
    el('coverLetterPreview').value = prepRes.application.cover_letter || '';

    const unanswered = prepRes.application.unanswered_questions || [];
    if (unanswered.length > 0) {
      el('unansweredBox').classList.remove('hidden');
      el('unansweredBox').textContent = `Needs your input (${unanswered.length}): ${unanswered.join(' | ')}`;
    } else {
      el('unansweredBox').classList.add('hidden');
    }

    showStatus('Job scored and application package prepared!', 'info');
  } catch (err) {
    showStatus(err.message || 'Failed to prepare current job.', 'error');
  }
});

el('autofillBtn').addEventListener('click', async () => {
  if (!currentTab?.id) return;
  try {
    const ctx = preparedContext?.context || (await apiCall('/api/applications/copilot-context'));
    const app = preparedContext?.application || {};
    const primaryResume = (ctx.resumes || []).find((r) => r.is_primary) || ctx.resumes?.[0];

    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: currentTab.id },
      func: injectedAutofillForm,
      args: [
        {
          profile: ctx.profile,
          preferences: ctx.preferences,
          coverLetter: app.cover_letter || '',
          formAnswers: app.form_answers || [],
          resumeName: primaryResume?.file_name || '',
        },
      ],
    });

    if (result.pausedForCaptcha) {
      showStatus('Paused: CAPTCHA detected. Solve it manually, then review & submit.', 'error');
      return;
    }

    const extra =
      result.needsAttention?.length > 0
        ? ` Please review: ${result.needsAttention.slice(0, 3).join('; ')}`
        : ' Review and click Submit on the portal.';
    showStatus(`Autofilled ${result.filledCount} field(s).${extra}`, 'info');
  } catch (err) {
    showStatus(err.message || 'Autofill failed.', 'error');
  }
});

el('markSubmittedBtn').addEventListener('click', async () => {
  if (!preparedContext?.application?.id) {
    showStatus('Prepare a job first before logging submission.', 'error');
    return;
  }
  try {
    const confirmationId =
      el('confirmRefInput').value.trim() ||
      `EXT-${currentPortal?.id || 'portal'}-${Date.now()}`;
    const res = await apiCall(
      `/api/applications/${preparedContext.application.id}/decision`,
      'POST',
      {
        action: 'complete_manual',
        confirmationId,
        notes: 'Submitted via Chrome Extension Copilot',
      }
    );
    el('appStatusBadge').textContent = res.application.status;
    showStatus(`Logged as submitted (${confirmationId}).`, 'info');
  } catch (err) {
    showStatus(err.message || 'Failed to log submission.', 'error');
  }
});

void init();
