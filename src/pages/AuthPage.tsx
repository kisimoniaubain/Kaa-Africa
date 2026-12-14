import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { notifyAuthChange, type HomeloRole } from '../lib/session'
import { dashboardPathForRole } from '../lib/dashboardRoutes'
import logo from '../assets/logo.png'
import { apiFetch as fetch } from '../lib/api'

export function AuthPage({ mode }: { mode:'login'|'register' }) {
  const [role,setRole]=useState<Exclude<HomeloRole, 'ADMIN'>>('TENANT')
  const [fullName,setFullName]=useState('')
  const [email,setEmail]=useState('')
  const [password,setPassword]=useState('')
  const [showPassword,setShowPassword]=useState(false)
  const [error,setError]=useState('')
  const [loading,setLoading]=useState(false)
  const navigate=useNavigate()
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setLoading(true)
    try {
      const response=await fetch(`/api/auth/${mode==='register'?'register':'login'}`,{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify(mode==='register'?{fullName,email,password,role}:{email,password}),
      })
      let data: { error?: string; token?: string; user?: { id: string; fullName: string; email: string; role: HomeloRole }; welcomeEmailStatus?: string }
      try {
        data=await response.json()
      } catch {
        if (response.status===502 || response.status===503 || response.status===504) {
          throw new Error('Kaa Africa account service is unavailable. Please ensure the backend and database are running.')
        }
        throw new Error('Kaa Africa received an invalid response. Please try again shortly.')
      }
      if(!response.ok) {
        const messages: Record<string,string> = {
          EMAIL_ALREADY_REGISTERED: 'An account already uses this email. Please sign in instead.',
          INVALID_CREDENTIALS: 'That email and password do not match an account.',
          INVALID_REQUEST: 'Check the required fields and try again.',
          REGISTRATION_FAILED: 'We could not create your account. Please try again.',
        }
        throw new Error((data.error ? messages[data.error] : undefined) ?? 'Unable to sign in. Please try again.')
      }
      const token=data.token
      const user=data.user
      if (!token || !user) throw new Error('Kaa Africa received an invalid account response. Please try again.')
      localStorage.setItem('homelo.token',token)
      localStorage.setItem('homelo.user',JSON.stringify(user))
      notifyAuthChange()
      if(mode==='register') {
        const notice=data.welcomeEmailStatus==='SENT'
          ? `Welcome email sent to ${user.email}.`
          : `Your account is ready. A welcome email is queued for ${user.email}.`
        sessionStorage.setItem('homelo.welcome-notice',notice)
      }
      navigate(dashboardPathForRole(user.role))
    } catch (requestError) {
      setError(requestError instanceof TypeError
        ? 'Kaa Africa could not reach the account service. Please try again shortly.'
        : requestError instanceof Error
          ? requestError.message
          : 'Unable to connect to Kaa Africa.')
    } finally {
      setLoading(false)
    }
  }
  return (
    <main className="grid min-h-[calc(100vh-80px)] place-items-center px-5 py-12">
      <div className="w-full max-w-md rounded-3xl border border-[#D6DEEA] bg-white p-7 shadow-[0_20px_60px_rgba(38,70,49,.08)] sm:p-9">
        <Link to="/" aria-label="Kaa Africa home" className="mb-8 inline-flex">
          <img src={logo} alt="Kaa Africa logo" className="h-16 w-40 object-contain object-left" />
        </Link>
        <h1 className="text-3xl font-normal text-[#B71C1C]">{mode==='login'?'Welcome back':'Create your account'}</h1>
        {mode==='register' && <p className="mt-2 text-sm text-[#64748B]">Choose an account type for how you'll use Kaa Africa.</p>}
        <form onSubmit={submit}>
          {mode==='register' && <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3">{([
            ['TENANT','Property seeker'],
            ['LANDLORD','Property owner'],
            ['PROPERTY_SELLER','Property seller'],
            ['REAL_ESTATE_AGENT','Real estate agent'],
            ['REAL_ESTATE_AGENCY','Real estate agency'],
            ['LAND_SELLER','Sell land'],
          ] as const).map(([value,label])=><button type="button" key={value} onClick={()=>setRole(value)} className={`rounded-xl border px-3 py-3 text-xs font-normal ${role===value?'border-[#B71C1C] bg-[#EAF0F8] text-[#B71C1C]':'border-[#D6DEEA]'}`}>{label}</button>)}</div>}
          {mode==='register' && <label className="mt-5 block text-sm font-normal">Your name<input required minLength={2} autoComplete="name" value={fullName} onChange={(event)=>setFullName(event.target.value)} className="mt-2 w-full rounded-xl border border-[#D6DEEA] px-4 py-3"/></label>}
          <label className="mt-5 block text-sm font-normal">Email<input required type="email" autoComplete="email" autoCapitalize="none" value={email} onChange={(event)=>setEmail(event.target.value)} className="mt-2 w-full rounded-xl border border-[#D6DEEA] px-4 py-3"/></label>
          <label htmlFor="account-password" className="mt-4 block text-sm font-normal">Password</label>
          <div className="relative mt-2">
            <input id="account-password" required minLength={mode==='register'?10:1} autoComplete={mode==='register'?'new-password':'current-password'} type={showPassword?'text':'password'} value={password} onChange={(event)=>setPassword(event.target.value)} className="w-full rounded-xl border border-[#D6DEEA] px-4 py-3 pr-12"/>
            <button type="button" aria-label={showPassword?'Hide password':'Show password'} aria-pressed={showPassword} onClick={()=>setShowPassword(!showPassword)} className="absolute inset-y-0 right-0 grid w-12 place-items-center text-[#64748B] hover:text-[#12243F]">
              {showPassword?<EyeOff size={18}/>:<Eye size={18}/>}
            </button>
          </div>
          {mode==='register'&&<span className="mt-1 block text-xs font-normal text-[#64748B]">Use at least 10 characters. Your account is saved securely.</span>}
          {error&&<p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <button disabled={loading} className="mt-6 w-full rounded-xl bg-[#B71C1C] py-4 font-normal text-white disabled:opacity-60">{loading?'Please wait...':mode==='login'?'Log in':'Create account'}</button>
        </form>
        <p className="mt-5 text-center text-sm text-[#64748B]">{mode==='login'?<>New to Kaa Africa? <Link to="/register" className="font-normal text-[#B71C1C]">Sign up</Link></>:<>Already have an account? <Link to="/login" className="font-normal text-[#B71C1C]">Log in</Link></>}</p>
      </div>
    </main>
  )
}
