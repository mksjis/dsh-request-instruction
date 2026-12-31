// dsh-request-instruction — browser half.
// One compact button in the composer's left tool row opens a native modal
// dialog to edit, enable, or disable this Session's fixed instruction.

window.__ModuleLoader__.load({
  id: 'dsh-request-instruction',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const NS = 'request-instruction';
    const ROUTE = '/dsh-request-instruction/state';
    const MAX_TEXT = 20000;
    const STATE_CACHE = new Map();

    const ZH = {
      trigger: '固定指令',
      triggerOn: '固定指令（已启用）',
      triggerOff: '固定指令（未启用）',
      edit: '编辑固定指令',
      turnOn: '启用固定指令',
      turnOff: '停用固定指令',
      title: '会话固定指令',
      desc: '为当前会话保存一段固定指令。启用后，会在每次用户请求末尾追加一段带【固定指令】边界的指令块；只影响当前会话，停用后从下一次请求起不再追加。',
      enableLabel: '为此会话启用固定指令',
      textLabel: '固定指令内容',
      placeholder: '例如：除非我明确要求，否则不要修改任何文件；回答前先说明你打算怎么做。',
      emptyError: '启用时请先填写固定指令内容。',
      tooLongError: '固定指令不能超过 20000 个字符。',
      saved: '已保存，下一条请求起生效。',
      close: '关闭',
      cancel: '取消',
      save: '保存',
      saving: '保存中…',
      loading: '读取中…',
      stateOn: '已启用',
      stateOff: '未启用',
      loadError: '读取固定指令设置失败。',
      saveError: '保存失败。',
      retry: '重试',
      errorUnknownSession: '当前会话已不可用，无法读取或保存固定指令。',
      sessionOnly: '仅当前会话生效',
      sharedWithParent: '继承自主对话的固定指令',
    };
    const EN = {
      trigger: 'Instruction',
      triggerOn: 'Fixed instruction (enabled)',
      triggerOff: 'Fixed instruction (disabled)',
      edit: 'Edit fixed instruction',
      turnOn: 'Enable fixed instruction',
      turnOff: 'Disable fixed instruction',
      title: 'Session fixed instruction',
      desc: 'Save a fixed instruction for this session. When enabled, a delimited 【固定指令】 block is appended to every user request. Other sessions are not affected, and turning it off stops appending it from the next request.',
      enableLabel: 'Enable the fixed instruction for this session',
      textLabel: 'Instruction text',
      placeholder: 'For example: do not modify any files unless I explicitly ask; explain your plan before acting.',
      emptyError: 'Enter the instruction text before enabling it.',
      tooLongError: 'The instruction cannot exceed 20,000 characters.',
      saved: 'Saved. It takes effect from the next request.',
      close: 'Close',
      cancel: 'Cancel',
      save: 'Save',
      saving: 'Saving…',
      loading: 'Loading…',
      stateOn: 'Enabled',
      stateOff: 'Disabled',
      loadError: 'Failed to load the instruction setting.',
      saveError: 'Failed to save.',
      retry: 'Retry',
      errorUnknownSession: 'This session is no longer available, so the instruction cannot be read or saved.',
      sessionOnly: 'Applies to this session only',
      sharedWithParent: 'Inherited from the parent conversation',
    };

    const CSS = `
.ri-control{display:inline-flex;align-items:center;gap:6px;height:26px;padding:0 4px 0 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:1;white-space:nowrap;flex:none;transition:background-color .14s ease,color .14s ease,border-color .14s ease,box-shadow .14s ease;}
.ri-control:hover{border-color:var(--dsw-alias-border-l2);}
.ri-control[data-open="true"]{background:var(--dsw-alias-interactive-bg-active);border-color:var(--dsw-alias-border-l3);color:var(--dsw-alias-label-primary);}
.ri-control[data-active="true"]{color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--dsw-alias-button-info-fill) 10%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-button-info-fill) 45%,transparent);}
.ri-trigger{display:inline-flex;align-items:center;height:100%;padding:0;border:0;border-radius:999px;background:transparent;color:inherit;font:inherit;font-size:12px;line-height:1;cursor:pointer;white-space:nowrap;}
.ri-trigger:hover{color:var(--dsw-alias-label-primary);}
.ri-trigger:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:3px;}
.ri-quick-switch{position:relative;flex:none;width:30px;height:16px;padding:0;margin:0;border:0;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-label-secondary) 28%,transparent);cursor:pointer;outline:none;transition:background-color .16s ease,box-shadow .16s ease;}
.ri-quick-switch::after{content:"";position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;background:var(--dsw-alias-label-on-color);box-shadow:0 1px 2px rgba(0,0,0,.28);transition:transform .16s ease,background-color .16s ease;}
.ri-control[data-active="true"] .ri-quick-switch{background:var(--dsw-alias-label-primary);}
.ri-control[data-active="true"] .ri-quick-switch::after{transform:translateX(14px);background:var(--dsw-alias-bg-base);}
.ri-quick-switch:focus-visible{box-shadow:0 0 0 2px var(--dsw-alias-bg-base),0 0 0 4px var(--dsw-alias-brand-primary);}
.ri-quick-switch:disabled{opacity:.5;cursor:not-allowed;}
.ri-dialog{width:min(540px,calc(100vw - 32px));max-height:calc(100vh - 48px);margin:auto;padding:0;border:0;background:transparent;color:var(--dsw-alias-label-primary);}
.ri-dialog::backdrop{background:rgba(0,0,0,.55);backdrop-filter:blur(2px);}
.ri-card{display:flex;flex-direction:column;gap:14px;padding:18px;border-radius:16px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);box-shadow:0 24px 64px rgba(0,0,0,.5),0 2px 8px rgba(0,0,0,.18);color:var(--dsw-alias-label-primary);font:inherit;}
.ri-dialog[open] .ri-card{animation:ri-pop .16s ease-out;}
@keyframes ri-pop{from{opacity:0;transform:translateY(8px) scale(.985);}to{opacity:1;transform:none;}}
.ri-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;}
.ri-headmain{display:flex;align-items:flex-start;gap:12px;min-width:0;}
.ri-badge{flex:none;width:34px;height:34px;border-radius:10px;display:inline-flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--dsw-alias-button-info-fill) 16%,transparent);color:var(--dsw-alias-button-info-fill);}
.ri-title{margin:0;font-size:16px;line-height:1.35;font-weight:600;color:var(--dsw-alias-label-primary);}
.ri-desc{margin:4px 0 0;font-size:12px;line-height:1.55;color:var(--dsw-alias-label-secondary);}
.ri-x{flex:none;width:28px;height:28px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:19px;line-height:1;cursor:pointer;transition:background-color .14s ease,color .14s ease;}
.ri-x:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);}
.ri-x:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px;}
.ri-x:disabled{opacity:.4;cursor:not-allowed;}
.ri-toggle{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);font-size:13px;line-height:1.4;color:var(--dsw-alias-label-primary);cursor:pointer;transition:border-color .14s ease;}
.ri-toggle:hover{border-color:var(--dsw-alias-border-l2);}
.ri-toggle-input{appearance:none;-webkit-appearance:none;width:34px;height:20px;margin:0;border-radius:999px;background:var(--dsw-alias-border-l4);position:relative;flex:none;cursor:pointer;outline:none;transition:background-color .16s ease;}
.ri-toggle-input::after{content:"";position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:var(--dsw-alias-label-on-color);box-shadow:0 1px 3px rgba(0,0,0,.3);transition:transform .16s ease;}
.ri-toggle-input:checked{background:var(--dsw-alias-button-info-fill);}
.ri-toggle-input:checked::after{transform:translateX(14px);}
.ri-toggle-input:focus-visible{box-shadow:0 0 0 2px var(--dsw-alias-bg-base),0 0 0 4px var(--dsw-alias-brand-primary);}
.ri-toggle-input:disabled{opacity:.55;cursor:not-allowed;}
.ri-toggle-text{flex:1;min-width:0;}
.ri-toggle-state{font-size:11px;line-height:18px;padding:0 7px;border-radius:999px;color:var(--dsw-alias-label-tertiary);background:var(--dsw-alias-interactive-bg-hover);white-space:nowrap;}
.ri-toggle-state[data-on="true"]{color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 14%,transparent);}
.ri-field{display:flex;flex-direction:column;gap:6px;}
.ri-labelrow{display:flex;align-items:baseline;justify-content:space-between;gap:8px;}
.ri-label{font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary);}
.ri-count{font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));font-variant-numeric:tabular-nums;}
.ri-textarea{width:100%;box-sizing:border-box;min-height:150px;resize:vertical;padding:12px 13px;border-radius:10px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:1.6;outline:none;transition:border-color .14s ease,box-shadow .14s ease;}
.ri-textarea::placeholder{color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));opacity:.85;}
.ri-textarea:hover:not(:disabled){border-color:var(--dsw-alias-border-l3);}
.ri-textarea:focus{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-brand-primary) 20%,transparent);}
.ri-textarea:disabled{opacity:.6;cursor:not-allowed;}
.ri-loading{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--dsw-alias-label-secondary);}
.ri-spinner{width:12px;height:12px;border-radius:50%;border:2px solid color-mix(in srgb,var(--dsw-alias-label-secondary) 30%,transparent);border-top-color:var(--dsw-alias-label-primary);animation:ri-spin .7s linear infinite;flex:none;}
@keyframes ri-spin{to{transform:rotate(360deg);}}
.ri-error{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 11px;border-radius:9px;font-size:12px;line-height:1.45;color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,transparent);}
.ri-notice{padding:9px 11px;border-radius:9px;font-size:12px;line-height:1.45;color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 12%,transparent);}
.ri-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;}
.ri-scope{font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));}
.ri-actions{display:flex;align-items:center;gap:8px;margin-left:auto;}
.ri-btn{height:32px;padding:0 14px;border-radius:9px;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;font-weight:500;cursor:pointer;transition:background-color .14s ease,border-color .14s ease,transform .08s ease;}
.ri-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);border-color:var(--dsw-alias-border-l3);}
.ri-btn:active:not(:disabled){transform:translateY(1px);}
.ri-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px;}
.ri-btn:disabled{opacity:.5;cursor:not-allowed;}
.ri-btn-primary{border-color:transparent;background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-base);font-weight:600;}
.ri-btn-primary:hover:not(:disabled){background:color-mix(in srgb,var(--dsw-alias-label-primary) 88%,var(--dsw-alias-bg-base));border-color:transparent;}
.ri-btn-primary:active:not(:disabled){transform:translateY(1px);}
.ri-retry{flex:none;padding:0;border:0;background:none;color:var(--dsw-alias-label-primary);font:inherit;font-weight:600;text-decoration:underline;text-underline-offset:2px;cursor:pointer;}
.ri-retry:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px;border-radius:3px;}
@media (prefers-reduced-motion:reduce){.ri-control,.ri-trigger,.ri-quick-switch,.ri-quick-switch::after,.ri-card,.ri-x,.ri-toggle,.ri-toggle-input,.ri-toggle-input::after,.ri-textarea,.ri-btn{transition:none;}.ri-dialog[open] .ri-card,.ri-spinner{animation:none;}}
`;

    async function errorCode(response) {
      try {
        const body = await response.json();
        if (body !== null && typeof body === 'object') {
          if (typeof body.error === 'string' && body.error !== '') return body.error;
        }
      } catch {
        // ignore an unparseable error body
      }
      return '';
    }

    function useLocaleVersion(locale) {
      const [, setVersion] = React.useState(0);
      React.useEffect(
        () => locale.subscribe(() => setVersion((value) => value + 1)),
        [locale],
      );
    }

    function Launcher(props) {
      const { sessionId, locale, t } = props;
      useLocaleVersion(locale);

      const idBase = React.useId();
      const titleId = `${idBase}-title`;
      const descId = `${idBase}-desc`;
      const textId = `${idBase}-text`;
      const errorId = `${idBase}-error`;
      const dialogRef = React.useRef(null);

      const cached = STATE_CACHE.get(sessionId);
      const initial = cached !== undefined
        ? { enabled: cached.enabled === true, text: cached.text }
        : { enabled: false, text: '' };
      const [open, setOpen] = React.useState(false);
      const [saved, setSaved] = React.useState(initial);
      const [draft, setDraft] = React.useState(initial);
      const [loading, setLoading] = React.useState(true);
      const [loaded, setLoaded] = React.useState(cached !== undefined);
      const [saving, setSaving] = React.useState(false);
      const [error, setError] = React.useState('');
      const [notice, setNotice] = React.useState('');
      const [inherited, setInherited] = React.useState(cached?.inherited === true);
      const requestSeq = React.useRef(0);
      const mountedRef = React.useRef(true);

      React.useEffect(() => {
        mountedRef.current = true;
        return () => {
          mountedRef.current = false;
        };
      }, []);

      const load = React.useCallback(
        async (signal) => {
          const requestId = ++requestSeq.current;
          setLoading(true);
          if (!STATE_CACHE.has(sessionId)) setLoaded(false);
          setError('');
          setNotice('');
          try {
            const query = encodeURIComponent(sessionId);
            const response = await fetch(`${ROUTE}?sessionId=${query}`, { cache: 'no-store', signal });
            if (!response.ok) {
              const code = await errorCode(response);
              throw Object.assign(new Error(code || 'request_failed'), { code });
            }
            const data = await response.json();
            if (signal.aborted || requestId !== requestSeq.current) return;
            const next = {
              enabled: data?.enabled === true,
              text: typeof data?.text === 'string' ? data.text : '',
              inherited: data?.inherited === true,
            };
            STATE_CACHE.set(sessionId, next);
            if (!mountedRef.current) return;
            setSaved(next);
            setDraft(next);
            setInherited(next.inherited);
            setLoaded(true);
          } catch (caught) {
            if (caught?.name === 'AbortError' || signal.aborted || requestId !== requestSeq.current) return;
            if (mountedRef.current) {
              setError(caught?.code === 'unknown_session' ? t('errorUnknownSession') : t('loadError'));
            }
          } finally {
            if (mountedRef.current && requestId === requestSeq.current) setLoading(false);
          }
        },
        [sessionId, t],
      );

      React.useEffect(() => {
        const controller = new AbortController();
        load(controller.signal);
        return () => controller.abort();
      }, [load]);

      React.useEffect(() => {
        const dialog = dialogRef.current;
        if (dialog === null) return;
        if (open && !dialog.open) dialog.showModal();
        else if (!open && dialog.open) dialog.close();
      }, [open]);

      const active = saved.enabled && saved.text.trim().length > 0;

      const retryLoad = () => {
        const controller = new AbortController();
        load(controller.signal);
      };

      const updateDraft = (patch) => {
        setDraft((current) => ({ ...current, ...patch }));
        setError('');
        setNotice('');
      };

      const openEditor = () => {
        setDraft(saved);
        setError('');
        setNotice('');
        setOpen(true);
        if (!loaded && !loading) {
          const controller = new AbortController();
          load(controller.signal);
        }
      };

      const handleQuickToggle = async () => {
        if (saving || loading || !loaded) return;
        const nextEnabled = !active;
        if (nextEnabled && saved.text.trim().length === 0) {
          setDraft({ ...saved, enabled: true });
          setError('');
          setNotice('');
          setOpen(true);
          return;
        }
        const previous = saved;
        const optimistic = { ...saved, enabled: nextEnabled };
        STATE_CACHE.set(sessionId, { ...optimistic, inherited });
        setSaved(optimistic);
        setSaving(true);
        setError('');
        setNotice('');
        try {
          const response = await fetch(ROUTE, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ sessionId, enabled: nextEnabled, text: saved.text.trim() }),
          });
          if (!response.ok) {
            const code = await errorCode(response);
            throw Object.assign(new Error(code || 'save_failed'), { code });
          }
          const data = await response.json();
          const next = {
            enabled: data?.enabled === true,
            text: typeof data?.text === 'string' ? data.text : '',
            inherited: data?.inherited === true,
          };
          STATE_CACHE.set(sessionId, next);
          if (!mountedRef.current) return;
          setSaved(next);
          setDraft(next);
          setInherited(next.inherited);
        } catch (caught) {
          STATE_CACHE.set(sessionId, { ...previous, inherited });
          if (mountedRef.current) {
            setSaved(previous);
            setDraft(previous);
            setError(caught?.code === 'unknown_session' ? t('errorUnknownSession') : t('saveError'));
            setOpen(true);
          }
        } finally {
          if (mountedRef.current) setSaving(false);
        }
      };

      const handleSave = async () => {
        if (saving || loading || !loaded) return;
        const text = draft.text.trim();
        if (draft.enabled && text.length === 0) {
          setNotice('');
          setError(t('emptyError'));
          return;
        }
        if (text.length > MAX_TEXT) {
          setNotice('');
          setError(t('tooLongError'));
          return;
        }
        setSaving(true);
        setError('');
        setNotice('');
        try {
          const response = await fetch(ROUTE, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ sessionId, enabled: draft.enabled, text }),
          });
          if (!response.ok) {
            const code = await errorCode(response);
            throw Object.assign(new Error(code || 'save_failed'), { code });
          }
          const data = await response.json();
          const next = {
            enabled: data?.enabled === true,
            text: typeof data?.text === 'string' ? data.text : '',
            inherited: data?.inherited === true,
          };
          STATE_CACHE.set(sessionId, next);
          if (!mountedRef.current) return;
          setSaved(next);
          setDraft(next);
          setInherited(next.inherited);
          setNotice(t('saved'));
        } catch (caught) {
          if (mountedRef.current) {
            setError(caught?.code === 'unknown_session' ? t('errorUnknownSession') : t('saveError'));
          }
        } finally {
          if (mountedRef.current) setSaving(false);
        }
      };

      const disabled = loading || saving || !loaded;
      const closeDialog = () => {
        if (!saving) setOpen(false);
      };

      return h(
        React.Fragment,
        null,
        h('style', null, CSS),
        h(
          'span',
          {
            className: 'ri-control',
            'data-active': active ? 'true' : 'false',
            'data-open': open ? 'true' : 'false',
            'data-loading': !loaded ? 'true' : 'false',
            'aria-busy': !loaded,
          },
          h(
            'button',
            {
              type: 'button',
              className: 'ri-trigger',
              title: t('edit'),
              'aria-label': t('edit'),
              'aria-haspopup': 'dialog',
              'aria-expanded': open,
              onClick: openEditor,
            },
            t('trigger'),
          ),
          h('button', {
            type: 'button',
            className: 'ri-quick-switch',
            role: 'switch',
            'aria-checked': active,
            'aria-label': active ? t('turnOff') : t('turnOn'),
            title: active ? t('turnOff') : t('turnOn'),
            disabled,
            onClick: handleQuickToggle,
          }),
        ),
        h(
          'dialog',
          {
            ref: dialogRef,
            className: 'ri-dialog',
            'aria-labelledby': titleId,
            'aria-describedby': descId,
            onClose: () => setOpen(false),
            onCancel: (event) => {
              event.preventDefault();
              if (!saving) setOpen(false);
            },
            onClick: (event) => {
              if (!saving && event.target === event.currentTarget) setOpen(false);
            },
          },
          h(
            'div',
            { className: 'ri-card' },
            h(
              'div',
              { className: 'ri-head' },
              h(
                'div',
                { className: 'ri-headmain' },
                h(
                  'span',
                  { className: 'ri-badge', 'aria-hidden': 'true' },
                  h(
                    'svg',
                    {
                      width: 18,
                      height: 18,
                      viewBox: '0 0 24 24',
                      fill: 'none',
                      stroke: 'currentColor',
                      strokeWidth: 1.8,
                      strokeLinecap: 'round',
                      strokeLinejoin: 'round',
                    },
                    h('path', { d: 'M6 4h12a1.5 1.5 0 0 1 1.5 1.5v13A1.5 1.5 0 0 1 18 20H6a1.5 1.5 0 0 1-1.5-1.5v-13A1.5 1.5 0 0 1 6 4Z' }),
                    h('path', { d: 'M8.5 9h7M8.5 12.5h7M8.5 16h4' }),
                  ),
                ),
                h(
                  'div',
                  null,
                  h('h2', { id: titleId, className: 'ri-title' }, t('title')),
                  h('p', { id: descId, className: 'ri-desc' }, t('desc')),
                ),
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'ri-x',
                  'aria-label': t('close'),
                  title: t('close'),
                  disabled: saving,
                  onClick: closeDialog,
                },
                '×',
              ),
            ),
            h(
              'label',
              { className: 'ri-toggle' },
              h('input', {
                type: 'checkbox',
                className: 'ri-toggle-input',
                checked: draft.enabled,
                disabled,
                role: 'switch',
                onChange: (event) => updateDraft({ enabled: event.target.checked }),
              }),
              h('span', { className: 'ri-toggle-text' }, t('enableLabel')),
              h(
                'span',
                { className: 'ri-toggle-state', 'data-on': draft.enabled ? 'true' : 'false' },
                draft.enabled ? t('stateOn') : t('stateOff'),
              ),
            ),
            h(
              'div',
              { className: 'ri-field' },
              h(
                'div',
                { className: 'ri-labelrow' },
                h('label', { htmlFor: textId, className: 'ri-label' }, t('textLabel')),
                h('span', { className: 'ri-count' }, `${draft.text.length}/${MAX_TEXT}`),
              ),
              h('textarea', {
                id: textId,
                className: 'ri-textarea',
                value: draft.text,
                rows: 7,
                maxLength: MAX_TEXT,
                disabled,
                placeholder: t('placeholder'),
                'aria-describedby': `${descId}${error !== '' ? ` ${errorId}` : ''}`,
                onChange: (event) => updateDraft({ text: event.target.value }),
              }),
            ),
            loading
              ? h(
                  'div',
                  { className: 'ri-loading', role: 'status' },
                  h('span', { className: 'ri-spinner', 'aria-hidden': 'true' }),
                  h('span', null, t('loading')),
                )
              : null,
            error !== ''
              ? h(
                  'div',
                  { id: errorId, className: 'ri-error', role: 'alert' },
                  h('span', null, error),
                  !loading && !loaded
                    ? h(
                        'button',
                        { type: 'button', className: 'ri-retry', onClick: retryLoad },
                        t('retry'),
                      )
                    : null,
                )
              : null,
            notice !== ''
              ? h('div', { className: 'ri-notice', role: 'status', 'aria-live': 'polite' }, notice)
              : null,
            h(
              'div',
              { className: 'ri-foot' },
              h('span', { className: 'ri-scope' }, inherited ? t('sharedWithParent') : t('sessionOnly')),
              h(
                'div',
                { className: 'ri-actions' },
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'ri-btn',
                    disabled: saving,
                    onClick: closeDialog,
                  },
                  notice !== '' ? t('close') : t('cancel'),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'ri-btn ri-btn-primary',
                    disabled,
                    onClick: handleSave,
                  },
                  saving ? t('saving') : t('save'),
                ),
              ),
            ),
          ),
        ),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, { zh: ZH, en: EN }),
          'request-instruction: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        const Entry = (props) => h(Launcher, { key: props.sessionId, ...props, locale: ctx.locale, t });
        ctx.slots.inject('conversation.input.left', () =>
          ctx.slots.register(
            {
              name: 'conversation.input.left',
              id: 'request-instruction',
              order: 20,
              label: () => t('trigger'),
            },
            Entry,
          ),
        );
      },
    };
  },
});
