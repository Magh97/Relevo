export class ApiError extends Error {
  constructor(problem) {
    super(problem.title || problem.code || 'Error de la API');
    this.name = 'ApiError';
    this.status = problem.status ?? 0;
    this.code = problem.code ?? null;
    this.title = problem.title ?? '';
    this.detail = problem.detail ?? '';
    this.errors = Array.isArray(problem.errors) ? problem.errors : [];
    this.contentType = problem.contentType ?? '';
  }
}

export async function apiRequest(path, { method = 'GET', body, signal, headers = {} } = {}) {
  const requestHeaders = { Accept: 'application/json', ...headers };
  const options = { method, credentials: 'same-origin', headers: requestHeaders, signal };
  if (body !== undefined) {
    requestHeaders['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`/api${path}`, options);
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      title: 'No fue posible conectar con el servidor.',
      detail: error?.message || 'Error de red',
    });
  }

  const raw = await response.text();
  let data = null;
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      data = raw;
    }
  }

  if (response.ok) return data;

  const contentType = response.headers?.get?.('content-type') || '';
  const problem = data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  throw new ApiError({
    status: Number.isFinite(Number(problem.status)) ? Number(problem.status) : response.status,
    code: typeof problem.code === 'string' ? problem.code : `HTTP_${response.status}`,
    title: typeof problem.title === 'string' ? problem.title : '',
    detail: typeof problem.detail === 'string' ? problem.detail : '',
    errors: Array.isArray(problem.errors) ? problem.errors : [],
    contentType,
  });
}

const ERROR_MESSAGES = {
  AUTH_REQUIRED: {
    title: 'La sesión expiró.',
    text: 'Inicie sesión nuevamente para continuar.',
  },
  INVALID_CREDENTIALS: {
    title: 'El correo o la contraseña no son correctos.',
    text: 'Verifique los datos e intente nuevamente.',
  },
  VALIDATION_ERROR: {
    title: 'Los datos proporcionados no son válidos.',
    text: 'Revise los campos marcados e intente nuevamente.',
  },
  EMAIL_MISMATCH: {
    title: 'La sesión activa corresponde a otro correo.',
    text: 'Cierre sesión e inicie con el correo de la invitación.',
  },
  ADMIN_CANNOT_JOIN: {
    title: 'Una cuenta de administración no puede unirse a un equipo.',
    text: 'Utilice una cuenta de miembro o lead para aceptar la invitación.',
  },
  ALREADY_MEMBER: {
    title: 'La cuenta ya pertenece a este equipo.',
    text: 'Puede ingresar al tablero desde la navegación principal.',
  },
  INVITATION_PENDING: {
    title: 'Ya existe una invitación pendiente.',
    text: 'Comparta el enlace pendiente o revóquelo antes de crear otro.',
  },
  INVITATION_EXPIRED: {
    title: 'La invitación venció.',
    text: 'Solicite una nueva invitación al lead del equipo.',
  },
  INVITATION_REVOKED: {
    title: 'La invitación fue revocada.',
    text: 'Solicite una nueva invitación al lead del equipo.',
  },
  INVITATION_USED: {
    title: 'La invitación ya fue utilizada.',
    text: 'El enlace es de un solo uso. Si ya pertenece al equipo, inicie sesión.',
  },
  NOT_FOUND: {
    title: 'El recurso solicitado no está disponible.',
    text: 'Verifique el enlace o solicite uno nuevo.',
  },
  FORBIDDEN: {
    title: 'No tiene permisos para realizar esta acción.',
    text: 'Si cree que es un error, contacte al lead del equipo o a administración.',
  },
  EMULATION_READ_ONLY: {
    title: 'Esta acción no está disponible durante la emulación.',
    text: 'La emulación es de solo lectura. Cierre la emulación para realizar cambios.',
  },
  TARGET_NOT_ELIGIBLE: {
    title: 'La cuenta seleccionada no es elegible.',
    text: 'Debe estar activa, no ser administradora y pertenecer al menos a un equipo.',
  },
  SPRINT_CLOSED: {
    title: 'El sprint está cerrado.',
    text: 'Las tarjetas de un sprint cerrado son de solo lectura. Se actualizará el tablero.',
  },
  SPRINT_END_IN_PAST: {
    title: 'La fecha de fin debe ser futura.',
    text: 'Elija una fecha de fin posterior a la fecha actual para crear el sprint.',
  },
  SPRINT_ALREADY_SCHEDULED: {
    title: 'Ya existe un sprint programado.',
    text: 'Cierre o modifique el sprint programado antes de crear otro.',
  },
  SPRINT_ALREADY_ACTIVE: {
    title: 'Ya existe un sprint activo.',
    text: 'Actualice la lista de sprints e intente nuevamente.',
  },
  SPRINT_NOT_ACTIVE: {
    title: 'El sprint no es el activo del equipo.',
    text: 'Solo se puede cerrar el sprint activo. Se actualizará la lista.',
  },
  PRIMARY_LEAD_REQUIRED: {
    title: 'Un equipo necesita un lead principal.',
    text: 'Designe un sucesor para poder cambiar de lead.',
  },
  NO_ACTIVE_SPRINT: {
    title: 'No hay un sprint activo.',
    text: 'El lead debe crear o activar un sprint para trabajar con tarjetas.',
  },
  BLOCKED_REASON_REQUIRED: {
    title: 'Se requiere un motivo para bloquear la tarjeta.',
    text: 'Escriba el motivo e intente nuevamente.',
  },
  INVALID_COLUMN_TRANSITION: {
    title: 'El movimiento entre columnas no es válido.',
    text: 'Actualice el tablero e intente con un destino permitido.',
  },
  CATEGORY_NOT_AVAILABLE: {
    title: 'La categoría no está disponible en el equipo.',
    text: 'Elija otra categoría o quite la selección.',
  },
  CATEGORY_NAME_DUPLICATE: {
    title: 'Ya existe una categoría con ese nombre en el equipo.',
    text: 'Elija otro nombre o reactive la categoría existente.',
  },
  REQUEST_NOT_PENDING: {
    title: 'La solicitud ya fue resuelta.',
    text: 'Actualice la lista para ver su estado actual.',
  },
  EMAIL_TAKEN: {
    title: 'El correo electrónico ya está en uso.',
    text: 'Ya existe una cuenta con ese correo electrónico.',
  },
  TEAM_NAME_DUPLICATE: {
    title: 'Ya existe un equipo con ese nombre.',
    text: 'Elija otro nombre para el equipo.',
  },
  INVALID_TIMEZONE: {
    title: 'La zona horaria no es válida.',
    text: 'Indique un identificador IANA válido, por ejemplo America/Mexico_City.',
  },
  CANNOT_DEACTIVATE_SELF: {
    title: 'No puede desactivar su propia cuenta.',
    text: 'Solicite a otro administrador que realice la desactivación.',
  },
  USER_INACTIVE: {
    title: 'La cuenta está inactiva.',
    text: 'Reactive la cuenta antes de asignarla como lead.',
  },
  ADMIN_NOT_MEMBER: {
    title: 'Una cuenta de administración no puede ser miembro.',
    text: 'Seleccione una cuenta que no sea de administración.',
  },
  PRIMARY_LEAD_ALREADY_ASSIGNED: {
    title: 'El equipo ya tiene Lead principal.',
    text: 'Solo puede existir un Lead principal por equipo.',
  },
  SUCCESSOR_ALREADY_ASSIGNED: {
    title: 'El equipo ya tiene un sucesor.',
    text: 'Solo puede existir un lead en preparación por equipo.',
  },
  EMULATION_ALREADY_OPEN: {
    title: 'Ya existe una emulación abierta.',
    text: 'Cierre la emulación actual antes de iniciar otra.',
  },
  NETWORK_ERROR: {
    title: 'No fue posible conectar con el servidor.',
    text: 'Revise la conexión e intente nuevamente.',
  },
};

export function describeError(error) {
  const status = error?.status ?? 0;
  const code = error?.code || 'ERROR';
  const mapped = ERROR_MESSAGES[code];
  const title = mapped?.title || error?.title || 'No fue posible completar la operación.';
  const text = mapped?.text || error?.detail || 'Intente nuevamente.';

  const detailParts = [];
  if (status) detailParts.push(String(status));
  detailParts.push(code);
  const contentType = error?.contentType || '';
  if (contentType.includes('problem+json') || (error instanceof ApiError && status > 0)) {
    detailParts.push('application/problem+json');
  }
  let detail = detailParts.join(' · ');
  if (error?.detail) detail += ` — ${error.detail}`;

  return {
    title,
    text,
    detail,
    code,
    status,
    errors: Array.isArray(error?.errors) ? error.errors : [],
  };
}
