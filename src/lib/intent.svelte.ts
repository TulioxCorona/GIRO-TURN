// Abrir una herramienta de práctica desde otra pantalla (los consejos de Inicio y de Fases).
export type Tool = 'cross' | 'f2l' | 'oll' | 'pll' | 'recog-oll' | 'recog-pll' | 'phases';
class Intent {
  pending = $state<{ tool: Tool; ids?: string[] } | null>(null);
  open(tool: Tool, ids?: string[]) { this.pending = { tool, ids }; }
  take() { const p = this.pending; this.pending = null; return p; }
}
export const intent = new Intent();
