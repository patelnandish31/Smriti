import { Mic } from 'lucide-react';

const logoFiles = [
  ['ChatGPT', 'chatgpt', '/logos/chat_gpt.svg'],
  ['Chrome', 'chrome', '/logos/google-chrome-logo-icon_svgstack_com_28051787993765.svg'],
  ['Claude', 'claude', '/logos/claude-app-logo_svgstack_com_36991787993474.svg'],
  ['Copilot', 'copilot', '/logos/copilot-app-logo_svgstack_com_36941787993498.svg'],
  ['Cursor', 'cursor', '/logos/cursor-ai-logo_svgstack_com_71301787994256.svg'],
  ['DeepSeek', 'deepseek', '/logos/deepseek-app-logo_svgstack_com_37081787993522.svg'],
  ['Notion', 'Notion', 'logos/notion-logo_svgstack_com_37381787996026.svg'],
  ['Gemini', 'gemini', '/logos/gemini-app-logo_svgstack_com_37161787993549.svg'],
  ['Gmail', 'gmail', '/logos/google-gmail-ios-app-logo_svgstack_com_71551787993681.svg'],
  ['Google', 'google', '/logos/google-logo_svgstack_com_50421787993661.svg'],
  ['Grok', 'grok', '/logos/grok-ai-app-logo_svgstack_com_37211787993589.svg'],
  ['Mistral', 'mistral', '/logos/mistral-ai-app-logo_svgstack_com_37351787993569.svg'],
  ['Codex', 'codex', '/logos/Codex_OpenAi.png'],
  ['Ollama', 'ollama', '/logos/ollama-logo_svgstack_com_71401787994282.svg'],
  ['OpenCode', 'opencode', '/logos/opencode_logo.png'],
  ['Qwen', 'qwen', '/logos/qwenlm-app-logo_svgstack_com_37531787993612.svg'],
  ['VS Code', 'vscode', '/logos/visual-studio-code-logo_svgstack_com_31541787994215.svg'],
  ['X', 'x', '/logos/X.png'],
  ['YouTube', 'youtube', '/logos/youtube-ios-app-logo_svgstack_com_71531787993892.svg'],
] as const;

const dockKeys = new Set(['chatgpt', 'gemini', 'cursor', 'vscode', 'copilot', 'gmail']);

const AppChip = ({ app }: { app: (typeof logoFiles)[number] }) => {
  const [name, key, src] = app;
  return (
    <span className={`app-chip app-chip--${key}`} aria-label={name} title={name}>
      <img src={src} alt={name} />
    </span>
  );
};

export const WorkspaceShowcase = () => (
  <section className="workspace rv" aria-labelledby="workspace-title">
    <div className="workspace__heading"><span className="workspace__kicker">ONE MEMORY LAYER</span><h2 id="workspace-title" style={{ fontFamily: 'Inter, system-ui, sans-serif', fontWeight: 400, letterSpacing: '-.03em' }}>Works everywhere<br /><em style={{ fontFamily: 'Inter, system-ui, sans-serif', fontWeight: 400, fontStyle: 'italic', color: '#71717a' }}>you already work.</em></h2><p>Smriti connects the things you save with the tools you use to think, write, build, and ship.</p></div>
    <div className="workspace__stage">
      <div className="workspace__marquee" aria-hidden="true">
        <div className="workspace__marquee-track">
          <div className="workspace__marquee-inner">
            {logoFiles.map(app => <AppChip app={app} key={app[1]} />)}
            {logoFiles.map(app => <AppChip app={app} key={`${app[1]}-copy`} />)}
          </div>
        </div>
      </div>
      <div className="laptop">
        <div className="laptop__screen">
          <div className="laptop__wallpaper" />
          <div className="laptop__notch" />
          <div className="smriti-orb"><img src="/assets/blue_logo_png.png" alt="" /><span /><Mic size={15} /></div>
          <div className="smriti-dock"><img src="/assets/blue_logo_png.png" alt="Smriti" /><span className="dock-divider" />{logoFiles.filter(app => dockKeys.has(app[1])).map(([name, key, src]) => <img className="dock-logo" src={src} alt={name} key={key} />)}</div>
        </div>
        <div className="laptop__base" />
      </div>
    </div>
    <div className="workspace__features"><span>Remember it</span><span>Find it anywhere</span><span>Use it with any AI</span></div>
  </section>
);
