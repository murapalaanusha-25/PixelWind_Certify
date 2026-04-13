import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useAuth, UserRole } from '@/context/AuthContext'
import { useTheme } from '@/context/ThemeContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import {
  RiShieldUserLine, RiUserSettingsLine, RiGraduationCapLine,
  RiSunLine, RiMoonLine, RiLockLine, RiMailLine, RiSettings3Line
} from 'react-icons/ri'

interface LoginCardProps {
  role: UserRole
  title: string
  icon: React.ReactNode
  color: string
  index: number
}

function LoginCard({ role, title, icon, color, index }: LoginCardProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const { login } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email || !password) {
      toast({ title: 'Missing fields', description: 'Please enter email and password', variant: 'destructive' })
      return
    }
    setLoading(true)
    try {
      await login(email, password, role)
      if (role === 'SUPER_ADMIN') navigate('/super-admin/dashboard')
      else if (role === 'ADMIN') navigate('/admin/dashboard')
      else navigate('/student/dashboard')
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Login failed'
      toast({ title: 'Login failed', description: msg, variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.1, duration: 0.5 }}
      className="flex-1 min-w-[280px] max-w-sm"
    >
      <div className="rounded-2xl border bg-card shadow-lg overflow-hidden">
        <div className={`${color} p-6 text-white`}>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 text-2xl">
              {icon}
            </div>
            <div>
              <h2 className="text-lg font-bold">{title}</h2>
              <p className="text-xs opacity-80">{role.replace('_', ' ')}</p>
            </div>
          </div>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="space-y-2">
            <Label htmlFor={`${role}-email`}>Email Address</Label>
            <div className="relative">
              <RiMailLine className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                id={`${role}-email`}
                type="email"
                placeholder="Enter your email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${role}-password`}>Password</Label>
            <div className="relative">
              <RiLockLine className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                id={`${role}-password`}
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? 'Signing in...' : `Sign in as ${title.split(' ')[0]}`}
          </Button>
        </form>
      </div>
    </motion.div>
  )
}

export default function LoginPage() {
  const { theme, toggleTheme } = useTheme()

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 dark:from-slate-950 dark:to-slate-900 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600">
            <RiSettings3Line className="text-white text-lg" />
          </div>
          <div>
            <span className="text-xl font-bold text-foreground">PixelWind</span>
            <p className="text-xs text-muted-foreground">Training & Certificate Management</p>
          </div>
        </div>
        <Button variant="ghost" size="icon" onClick={toggleTheme}>
          {theme === 'dark' ? <RiSunLine className="h-5 w-5" /> : <RiMoonLine className="h-5 w-5" />}
        </Button>
      </div>

      {/* Main */}
      <div className="flex flex-1 flex-col items-center justify-center px-6 pb-12">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-10 text-center"
        >
          <h1 className="text-3xl font-bold text-foreground mb-2">Welcome to PixelWind</h1>
          <p className="text-muted-foreground">Select your role and sign in to continue</p>
        </motion.div>

        <div className="flex flex-col lg:flex-row gap-6 w-full max-w-5xl justify-center">
          <LoginCard
            role="SUPER_ADMIN"
            title="Super Admin"
            icon={<RiShieldUserLine />}
            color="bg-gradient-to-r from-purple-600 to-purple-700"
            index={0}
          />
          <LoginCard
            role="ADMIN"
            title="Admin"
            icon={<RiUserSettingsLine />}
            color="bg-gradient-to-r from-blue-600 to-blue-700"
            index={1}
          />
          <LoginCard
            role="STUDENT"
            title="Student"
            icon={<RiGraduationCapLine />}
            color="bg-gradient-to-r from-emerald-600 to-emerald-700"
            index={2}
          />
        </div>
      </div>
    </div>
  )
}
