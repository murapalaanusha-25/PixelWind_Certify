import { useQuery } from '@tanstack/react-query'
import api from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { formatDate } from '@/lib/utils'
import { RiCalendarCheckLine } from 'react-icons/ri'

const statusVariant: Record<string, 'success' | 'danger' | 'warning'> = { PRESENT: 'success', ABSENT: 'danger', LATE: 'warning' }

export default function StudentAttendancePage() {
  const { data, isLoading } = useQuery({ queryKey: ['student-attendance'], queryFn: () => api.get('/student/attendance').then(r => r.data) })

  return (
    <div className="space-y-4">
      {/* Summary cards */}
      <div className="grid grid-cols-3 gap-4">
        <Card><CardContent className="p-4 text-center"><p className="text-2xl font-bold text-blue-600">{data?.total ?? '—'}</p><p className="text-sm text-muted-foreground">Total Days</p></CardContent></Card>
        <Card><CardContent className="p-4 text-center"><p className="text-2xl font-bold text-emerald-600">{data?.present ?? '—'}</p><p className="text-sm text-muted-foreground">Present</p></CardContent></Card>
        <Card><CardContent className="p-4 text-center"><p className="text-2xl font-bold">{data?.percentage ?? '—'}%</p><p className="text-sm text-muted-foreground">Percentage</p></CardContent></Card>
      </div>

      {/* Attendance % bar */}
      {data && (
        <Card>
          <CardContent className="p-4">
            <div className="flex justify-between text-sm mb-2">
              <span>Attendance Progress</span>
              <span className={data.percentage >= 75 ? 'text-emerald-600' : 'text-red-500'}>{data.percentage}%</span>
            </div>
            <div className="h-3 w-full rounded-full bg-muted overflow-hidden">
              <div className={`h-full rounded-full transition-all ${data.percentage >= 75 ? 'bg-emerald-500' : 'bg-red-500'}`} style={{ width: `${data.percentage}%` }} />
            </div>
            <p className="text-xs text-muted-foreground mt-1">Minimum required: 75%</p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle className="text-base">Attendance Records</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? <p className="text-sm text-muted-foreground">Loading...</p> : !data?.records?.length ? (
            <p className="text-sm text-muted-foreground text-center py-8">No attendance records found.</p>
          ) : (
            <div className="space-y-2">
              {data.records.map((r: { _id: string; attendanceDate: string; status: string; markedByUsername: string; markedByEmployeeId: string }) => (
                <div key={r._id} className="flex items-center justify-between py-2 border-b last:border-0">
                  <div className="flex items-center gap-3">
                    <RiCalendarCheckLine className="text-muted-foreground" />
                    <div>
                      <p className="text-sm font-medium">{formatDate(r.attendanceDate)}</p>
                      <p className="text-xs text-muted-foreground">Marked by: {r.markedByUsername} ({r.markedByEmployeeId})</p>
                    </div>
                  </div>
                  <Badge variant={statusVariant[r.status]}>{r.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
