const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '')

let inMemoryAccessToken = null
let refreshInFlight = null
let onSessionExpiredCallback = null

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'network_error', requestId = null, details = [] } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.requestId = requestId
    this.details = details
  }
}

export function setAccessToken(token) {
  inMemoryAccessToken = token || null
}

export function getAccessToken() {
  return inMemoryAccessToken
}

export function setOnSessionExpired(cb) {
  onSessionExpiredCallback = cb
}

export function readCookie(name) {
  if (typeof document === 'undefined') return null
  const prefix = `${name}=`
  const parts = document.cookie.split(';')
  for (const part of parts) {
    const trimmed = part.trim()
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length))
    }
  }
  return null
}

async function parseErrorResponse(res) {
  const requestId = res.headers.get('X-Request-ID')
  let payload = null
  try {
    payload = await res.json()
  } catch {
    payload = null
  }

  if (payload && payload.error) {
    return new ApiError(payload.error.message || 'Permintaan gagal diproses.', {
      status: res.status,
      code: payload.error.code || `http_${res.status}`,
      requestId: payload.error.request_id || requestId,
      details: Array.isArray(payload.error.details) ? payload.error.details : [],
    })
  }

  if (payload && typeof payload.detail === 'string') {
    return new ApiError(payload.detail, {
      status: res.status,
      code: `http_${res.status}`,
      requestId,
    })
  }

  return new ApiError(`Permintaan gagal (HTTP ${res.status}).`, {
    status: res.status,
    code: `http_${res.status}`,
    requestId,
  })
}

async function rawFetch(path, options = {}) {
  const url = `${API_BASE}${path}`
  try {
    return await fetch(url, {
      credentials: 'include',
      ...options,
    })
  } catch {
    throw new ApiError(
      'Tidak dapat terhubung ke server backend SIMPUL FT. Pastikan server API berjalan di http://127.0.0.1:8000.',
      { status: 0, code: 'network_error' }
    )
  }
}

export async function refreshAccessToken() {
  if (refreshInFlight) return refreshInFlight

  refreshInFlight = (async () => {
    const csrf = readCookie('simpul_csrf')
    const headers = {}
    if (csrf) headers['X-CSRF-Token'] = csrf

    const res = await rawFetch('/auth/refresh', {
      method: 'POST',
      headers,
    })

    if (!res.ok) {
      setAccessToken(null)
      throw await parseErrorResponse(res)
    }

    const data = await res.json()
    setAccessToken(data.access_token)
    return data
  })()

  try {
    return await refreshInFlight
  } finally {
    refreshInFlight = null
  }
}

async function apiRequest(
  path,
  {
    method = 'GET',
    body = undefined,
    isFormData = false,
    headers = {},
    auth = 'auto',
    skipRefresh = false,
    expectBlob = false,
  } = {}
) {
  const reqHeaders = { ...headers }

  if (body !== undefined && !isFormData && !reqHeaders['Content-Type']) {
    reqHeaders['Content-Type'] = 'application/json'
  }

  if (auth !== 'none' && inMemoryAccessToken && !reqHeaders.Authorization) {
    reqHeaders.Authorization = `Bearer ${inMemoryAccessToken}`
  }

  const makeCall = () =>
    rawFetch(path, {
      method,
      headers: reqHeaders,
      body:
        body === undefined
          ? undefined
          : isFormData
            ? body
            : JSON.stringify(body),
    })

  let res = await makeCall()

  const canRetryRefresh =
    res.status === 401 &&
    !skipRefresh &&
    auth !== 'none' &&
    Boolean(inMemoryAccessToken || readCookie('simpul_csrf'))

  if (canRetryRefresh) {
    try {
      const refreshed = await refreshAccessToken()
      if (refreshed?.access_token) {
        reqHeaders.Authorization = `Bearer ${refreshed.access_token}`
        res = await makeCall()
      }
    } catch {
      setAccessToken(null)
      if (onSessionExpiredCallback) onSessionExpiredCallback()
    }
  }

  if (!res.ok) {
    throw await parseErrorResponse(res)
  }

  if (expectBlob) {
    const blob = await res.blob()
    const disposition = res.headers.get('Content-Disposition') || ''
    const match = disposition.match(/filename="?([^";]+)"?/i)
    const filename = match ? match[1] : null
    return { blob, filename, contentType: res.headers.get('Content-Type') || '' }
  }

  if (res.status === 204) return null
  return res.json()
}

function buildQuery(params = {}) {
  const qs = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      qs.set(k, String(v))
    }
  })
  const str = qs.toString()
  return str ? `?${str}` : ''
}

export function triggerBrowserDownload(blob, filename) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename || 'unduhan'
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// --- Health & Status ---
export const getHealth = () => apiRequest('/health', { auth: 'none', skipRefresh: true })
export const getSimpulStatus = () =>
  apiRequest('/simpul/status', { auth: 'none', skipRefresh: true })

// --- Auth ---
export async function loginApi(identifier, password) {
  const data = await apiRequest('/auth/login', {
    method: 'POST',
    body: { identifier, password },
    auth: 'none',
    skipRefresh: true,
  })
  setAccessToken(data.access_token)
  return data
}

export async function logoutApi() {
  const csrf = readCookie('simpul_csrf')
  const headers = {}
  if (csrf) headers['X-CSRF-Token'] = csrf
  try {
    await apiRequest('/auth/logout', {
      method: 'POST',
      headers,
      auth: 'none',
      skipRefresh: true,
    })
  } finally {
    setAccessToken(null)
  }
}

export const getMeApi = () => apiRequest('/auth/me', { auth: 'required' })

export const changePasswordApi = (currentPassword, newPassword) =>
  apiRequest('/auth/change-password', {
    method: 'POST',
    body: {
      current_password: currentPassword,
      new_password: newPassword,
    },
    auth: 'required',
  })

// --- Public Categories & Content ---
export const listReportCategories = () =>
  apiRequest('/simpul/report-categories', { auth: 'none', skipRefresh: true })

export const listContentPages = () =>
  apiRequest('/simpul/content', { auth: 'none', skipRefresh: true })

export const getContentPage = (code) =>
  apiRequest(`/simpul/content/${encodeURIComponent(code)}`, {
    auth: 'none',
    skipRefresh: true,
  })

export const updateContentPage = (code, payload) =>
  apiRequest(`/simpul/staff/content/${encodeURIComponent(code)}`, {
    method: 'PUT',
    body: payload,
  })

// --- Reporter & Public Reports ---
export function createReportApi(formData, { anonymous = false } = {}) {
  return apiRequest('/simpul/reports', {
    method: 'POST',
    body: formData,
    isFormData: true,
    auth: anonymous ? 'none' : 'required',
    skipRefresh: anonymous,
  })
}

export const trackReportApi = (ticketNo, accessPin) =>
  apiRequest('/simpul/reports/track', {
    method: 'POST',
    body: { ticket_no: ticketNo, access_pin: accessPin },
    auth: 'none',
    skipRefresh: true,
  })

export const listMyReportsApi = () => apiRequest('/simpul/reports/mine')

export function getReportDetailApi(ticketNo, { trackToken = null } = {}) {
  const headers = {}
  if (trackToken) headers['X-Track-Token'] = trackToken
  return apiRequest(`/simpul/reports/${encodeURIComponent(ticketNo)}`, {
    headers,
    auth: trackToken ? 'none' : 'auto',
    skipRefresh: Boolean(trackToken),
  })
}

export function addReporterMessageApi(ticketNo, bodyText, { trackToken = null } = {}) {
  const headers = {}
  if (trackToken) headers['X-Track-Token'] = trackToken
  return apiRequest(`/simpul/reports/${encodeURIComponent(ticketNo)}/messages`, {
    method: 'POST',
    body: { body: bodyText },
    headers,
    auth: trackToken ? 'none' : 'auto',
    skipRefresh: Boolean(trackToken),
  })
}

export function addReporterEvidenceApi(ticketNo, files, { trackToken = null } = {}) {
  const formData = new FormData()
  for (const file of files) {
    formData.append('evidence', file)
  }
  const headers = {}
  if (trackToken) headers['X-Track-Token'] = trackToken
  return apiRequest(`/simpul/reports/${encodeURIComponent(ticketNo)}/evidence`, {
    method: 'POST',
    body: formData,
    isFormData: true,
    headers,
    auth: trackToken ? 'none' : 'auto',
    skipRefresh: Boolean(trackToken),
  })
}

export function cancelReportApi(ticketNo, { trackToken = null } = {}) {
  const headers = {}
  if (trackToken) headers['X-Track-Token'] = trackToken
  return apiRequest(`/simpul/reports/${encodeURIComponent(ticketNo)}/cancel`, {
    method: 'POST',
    headers,
    auth: trackToken ? 'none' : 'auto',
    skipRefresh: Boolean(trackToken),
  })
}

export function downloadEvidenceApi(ticketNo, fileId, { pin = null } = {}) {
  const headers = {}
  if (pin) headers['X-Report-PIN'] = pin
  return apiRequest(
    `/simpul/reports/${encodeURIComponent(ticketNo)}/evidence/${encodeURIComponent(fileId)}`,
    {
      headers,
      auth: pin ? 'none' : 'auto',
      skipRefresh: Boolean(pin),
      expectBlob: true,
    }
  )
}

export function requestMediationApi(ticketNo, payload, { trackToken = null } = {}) {
  const headers = {}
  if (trackToken) headers['X-Track-Token'] = trackToken
  return apiRequest(`/simpul/reports/${encodeURIComponent(ticketNo)}/mediation`, {
    method: 'POST',
    body: payload,
    headers,
    auth: trackToken ? 'none' : 'auto',
    skipRefresh: Boolean(trackToken),
  })
}

export function createReportFeedbackApi(
  ticketNo,
  payload,
  { pin = null, trackToken = null } = {}
) {
  const headers = {}
  if (pin) headers['X-Report-PIN'] = pin
  if (trackToken) headers['X-Track-Token'] = trackToken
  const useAnon = Boolean(pin || trackToken)
  return apiRequest(`/simpul/reports/${encodeURIComponent(ticketNo)}/feedback`, {
    method: 'POST',
    body: payload,
    headers,
    auth: useAnon ? 'none' : 'auto',
    skipRefresh: useAnon,
  })
}

// --- Aspirations ---
export const createAspirationApi = (payload) =>
  apiRequest('/simpul/aspirations', { method: 'POST', body: payload })

export const listMyAspirationsApi = () => apiRequest('/simpul/aspirations/mine')

export const listStaffAspirationsApi = (status) =>
  apiRequest(`/simpul/staff/aspirations${buildQuery({ status })}`)

export const respondAspirationApi = (aspirationId, payload) =>
  apiRequest(`/simpul/staff/aspirations/${encodeURIComponent(aspirationId)}`, {
    method: 'PATCH',
    body: payload,
  })

// --- Staff Reports ---
export const listStaffOfficersApi = () => apiRequest('/simpul/staff/officers')

export const listStaffReportsApi = (params = {}) =>
  apiRequest(`/simpul/staff/reports${buildQuery(params)}`)

export const getStaffReportDetailApi = (reportId) =>
  apiRequest(`/simpul/staff/reports/${encodeURIComponent(reportId)}`)

export const updateReportStatusApi = (reportId, payload) =>
  apiRequest(`/simpul/staff/reports/${encodeURIComponent(reportId)}/status`, {
    method: 'PATCH',
    body: payload,
  })

export const changeReportCategoryApi = (reportId, categoryCode) =>
  apiRequest(
    `/simpul/staff/reports/${encodeURIComponent(reportId)}/category${buildQuery({
      category_code: categoryCode,
    })}`,
    { method: 'PATCH' }
  )

export const addStaffReportMessageApi = (reportId, bodyText) =>
  apiRequest(`/simpul/staff/reports/${encodeURIComponent(reportId)}/messages`, {
    method: 'POST',
    body: { body: bodyText },
  })

export const assignReportOfficerApi = (reportId, payload) =>
  apiRequest(`/simpul/staff/reports/${encodeURIComponent(reportId)}/assignments`, {
    method: 'POST',
    body: payload,
  })

// --- Mediations ---
export const listMediationsApi = (params = {}) =>
  apiRequest(`/simpul/mediations${buildQuery(params)}`)

export const getMediationApi = (mediationId) =>
  apiRequest(`/simpul/mediations/${encodeURIComponent(mediationId)}`)

export const scheduleMediationApi = (mediationId, payload) =>
  apiRequest(`/simpul/mediations/${encodeURIComponent(mediationId)}/schedule`, {
    method: 'PATCH',
    body: payload,
  })

export const updateMediationResultApi = (mediationId, payload) =>
  apiRequest(`/simpul/mediations/${encodeURIComponent(mediationId)}/result`, {
    method: 'PATCH',
    body: payload,
  })

export const addMediationAgreementApi = (mediationId, payload) =>
  apiRequest(`/simpul/mediations/${encodeURIComponent(mediationId)}/agreements`, {
    method: 'POST',
    body: payload,
  })

export const updateMediationAgreementStatusApi = (mediationId, agreementId, status) =>
  apiRequest(
    `/simpul/mediations/${encodeURIComponent(mediationId)}/agreements/${encodeURIComponent(
      agreementId
    )}`,
    {
      method: 'PATCH',
      body: { status },
    }
  )

export const listMediationMonitoringApi = (overdueOnly = true) =>
  apiRequest(
    `/simpul/mediations/agreements/monitoring${buildQuery({ overdue_only: overdueOnly })}`
  )

// --- Dashboard ---
export const getDashboardApi = () => apiRequest('/simpul/dashboard')

export const exportDashboardCsvApi = () =>
  apiRequest('/simpul/dashboard/export.csv', { expectBlob: true })

// --- Notifications ---
export const listNotificationsApi = (params = {}) =>
  apiRequest(`/notifications${buildQuery(params)}`)

export const getUnreadNotificationCountApi = () => apiRequest('/notifications/unread-count')

export const markNotificationReadApi = (notificationId) =>
  apiRequest(`/notifications/${encodeURIComponent(notificationId)}/read`, {
    method: 'PATCH',
  })

// --- Users (Super Admin) ---
export const listUsersApi = (params = {}) => apiRequest(`/users${buildQuery(params)}`)

export const createUserApi = (payload) =>
  apiRequest('/users', { method: 'POST', body: payload })

export const importUsersCsvApi = (csvContent) =>
  apiRequest('/users/import', {
    method: 'POST',
    body: { csv_content: csvContent },
  })

export const getUserApi = (userId) => apiRequest(`/users/${encodeURIComponent(userId)}`)

export const updateUserApi = (userId, payload) =>
  apiRequest(`/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: payload,
  })
