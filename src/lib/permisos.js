/* =========================================================
   Roles y permisos (con Supabase)
   La base de datos aplica las mismas reglas: el visor no puede
   guardar y recibe los datos sin información financiera
   (supabase/tablas.sql → merla_vista_visor). Aquí solo se
   adapta la interfaz.
   ========================================================= */
export const ROLES = {
  admin: { nombre: 'Administrador', tono: 'oro', descripcion: 'Todo lo de Miembro y además gestiona usuarios: crea, asigna roles y da de baja cuentas.' },
  miembro: { nombre: 'Miembro', tono: 'neutro', descripcion: 'Registra y edita todo: inventario, compras, recetas, producción, pedidos, facturas y finanzas.' },
  visor: { nombre: 'Visor', tono: 'ambar', descripcion: 'Solo ve inventario, recetas, producción, colecciones y pedidos. No registra datos ni ve facturas, compras, finanzas, precios ni costos.' },
};

/** Módulos ocultos para quien no ve información financiera. */
const FINANCIEROS = ['facturas', 'finanzas', 'ajustes'];

/** rol null/undefined = modo local (sin usuarios): acceso completo. */
export function permisosDe(rol) {
  const completo = rol == null || rol === 'admin' || rol === 'miembro';
  return { rol: rol ?? null, esAdmin: rol === 'admin', puedeEditar: completo, veFinanzas: completo };
}

/** ¿Se muestra este módulo? «usuarios» solo existe con Supabase. */
export const rutaPermitida = (id, permisos, conCuentas) =>
  id === 'usuarios' ? conCuentas : permisos.veFinanzas || !FINANCIEROS.includes(id);
