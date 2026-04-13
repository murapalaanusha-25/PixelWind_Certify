import { useQuery } from '@tanstack/react-query'
import api from '@/lib/api'
import { useAuth } from '@/context/AuthContext'
import StatCard from '@/components/ui/StatCard'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { RiCalendarCheckLine, RiMoneyDollarCircleLine, RiAwardLine, RiBookOpenLine, RiCheckLine, RiCloseLine } from 'react-icons/ri'
import { formatCurrency, formatDate } from '@/lib/utils'

export default function StudentDashboard() {
  const { user } = useAuth()
  const { data: profile } = useQuery({ queryKey: ['student-profile'], queryFn: () => api.get('/student/profile').then(r => r.data) })
  const { data: attendance } = useQuery({ queryKey: ['student-attendance'], queryFn: () => api.get('/student/attendance').then(r => r.data) })
  const { data: fees } = useQuery({ queryKey: ['student-fees'], queryFn: () => api.get('/student/fees').then(r => r.data) })
  const { data: eligibility } = useQuery({ queryKey: ['student-eligibility'], queryFn: () => api.get('/student/eligibility').then(r => r.data) })
  const { data: certs = [] } = useQuery({ queryKey: ['student-certs'], queryFn: () => api.get('/student/certificates').then(r => r.data) })

  const Check = ({ ok, label }: { ok: boolean; label: string }) => (
    <div className="flex items-center gap-2 text-sm">
      {ok ? <RiCheckLine className="text-emerald-500 flex-shrink-0" /> : <RiCloseLine className="text-red-500 flex-shrink-0" />}
      <span className={ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>{label}</span>
    </div>
  )

  return (
    <div className="space-y-6">
      {/* Welcome */}
      <div className="rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 p-6 text-white">
        <p className="text-sm opacity-80 mb-1">Welcome back,</p>
        <h2 className="text-2xl font-bold">{user?.fullName || user?.username}</h2>
        <div className="flex flex-wrap gap-3 mt-3 text-sm opacity-90">
          <span>ID: {user?.studentId}</span>
          {profile?.course && <span>· {profile.course.title}</span>}
          {profile?.batch && <span>· {profile.batch.title}</span>}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard title="Attendance" value={attendance ? `${attendance.percentage}%` : '—'} icon={<RiCalendarCheckLine />} color="bg-blue-600" sub={attendance ? `${attendance.present}/${attendance.total} days` : ''} />
        <StatCard title="Fees Paid" value={fees ? formatCurrency(fees.paidAmount) : '—'} icon={<RiMoneyDollarCircleLine />} color="bg-emerald-600" sub={fees ? `Due: ${formatCurrency(fees.dueAmount)}` : ''} />
        <StatCard title="Certificates" value={certs.length} icon={<RiAwardLine />} color="bg-purple-600" />
        <StatCard title="Eligible" value={eligibility?.eligible ? 'Yes' : 'No'} icon={<RiBookOpenLine />} color={eligibility?.eligible ? 'bg-emerald-600' : 'bg-orange-500'} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Eligibility Status */}
        <Card>
          <CardHeader><CardTitle className="text-base">Certificate Eligibility</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {eligibility ? (
              <>
                <Check ok={eligibility.batchCompleted} label="Batch Completed" />
                <Check ok={eligibility.feesCleared} label={`Fees Cleared${!eligibility.feesCleared ? ` (Due: ${formatCurrency(eligibility.dueAmount)})` : ''}`} />
                <Check ok={eligibility.attendanceOk} label={`Attendance ${eligibility.attendancePercentage}% (minimum 75%)`} />
                <div className={`mt-4 rounded-lg p-3 text-center text-sm font-semibold ${eligibility.eligible ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-400' : 'bg-orange-50 text-orange-700 dark:bg-orange-900/20 dark:text-orange-400'}`}>
                  {eligibility.eligible ? 'You are eligible for certificate!' : 'Complete fees + 75% attendance + batch completion'}
                </div>
              </>
            ) : <p className="text-sm text-muted-foreground">Loading...</p>}
          </CardContent>
        </Card>

        {/* Batch Info */}
        <Card>
          <CardHeader><CardTitle className="text-base">Batch Information</CardTitle></CardHeader>
          <CardContent>
            {profile?.batch ? (
              <div className="space-y-3 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Batch:</span><span className="font-medium">{profile.batch.title}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Course:</span><span className="font-medium">{profile.course?.title}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Start:</span><span>{formatDate(profile.batch.startDate)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">End:</span><span>{formatDate(profile.batch.endDate)}</span></div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Status:</span>
                  <Badge variant={new Date() >= new Date(profile.batch.endDate) ? 'success' : 'warning'}>
                    {new Date() >= new Date(profile.batch.endDate) ? 'Completed' : 'Ongoing'}
                  </Badge>
                </div>
              </div>
            ) : <p className="text-sm text-muted-foreground">Loading...</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
