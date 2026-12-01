/* Adaptador local: guarda todo en localStorage de ESTE navegador.
   No sincroniza entre teléfonos. Para compartir datos, usa Supabase. */
const CLAVE = 'merla-studio-v1';

export const adaptadorLocal = {
  tipo: 'local',
  etiqueta: 'Guardado en este dispositivo',
  async cargar() {
    try { const s = localStorage.getItem(CLAVE); return s ? JSON.parse(s) : null; } catch { return null; }
  },
  async guardar(state) {
    try { localStorage.setItem(CLAVE, JSON.stringify(state)); }
    catch (e) { throw new Error('No hay espacio en el almacenamiento del navegador. Exporta un respaldo y reduce fotos.'); }
  },
  suscribir(cb) {
    const f = (e) => { if (e.key === CLAVE && e.newValue) { try { cb(JSON.parse(e.newValue)); } catch { /* ignorar */ } } };
    window.addEventListener('storage', f);
    return () => window.removeEventListener('storage', f);
  },
};
