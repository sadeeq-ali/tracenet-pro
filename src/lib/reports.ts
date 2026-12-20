import { useEffect, useState } from 'react'
import { apiRequest } from './api'

export type Category = { id: string; name: string; slug: string }
export type ReportImage = { key: string; url: string; name: string }
export type Report = {
  id: string; referenceCode: string; title: string; description: string; reportType: 'Lost' | 'Found';
  status: string; brand?: string; color?: string; category: Category; reporter: { id: string; name: string };
  location: { name: string; campus: string; area?: string; details?: string }; occurredAt: string; createdAt: string;
  updatedAt: string; images: ReportImage[]; canManage: boolean; moderationStatus?: string; moderationReason?: string;
  privateDetails?: { characteristics?: string; serialNumber?: string; verificationQuestion?: string; verificationAnswer?: string };
}
export type ReportPage = { items: Report[]; total: number; page: number; limit: number; pages: number }

export function useApiData<T>(path: string, revision = 0) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let current = true
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 15000)
    setLoading(true); setError(''); setData(null)
    apiRequest<T>(path, { signal: controller.signal }).then(result => { if (current) setData(result) })
      .catch(error => { if (current) setError(error.message) })
      .finally(() => { clearTimeout(timeout); if (current) setLoading(false) })
    return () => { current = false; clearTimeout(timeout); controller.abort() }
  }, [path, revision])
  return { data, error, loading }
}

export const reportLocations = ['KUST Central Library', 'Institute of Computing', 'Main Cafeteria', 'University Auditorium', 'Computer Laboratory', 'Sports Ground', 'University Hostel', 'Main Gate']
export const reportStatuses = ['Active', 'Matched', 'Claimed', 'Recovered', 'Closed', 'Archived']
