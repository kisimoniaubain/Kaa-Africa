import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Home } from 'lucide-react'
import { notifyAuthChange, type HomeloRole } from '../lib/session'
import { dashboardPathForRole } from '../lib/dashboardRoutes'

export function AuthPage({ mode }: { mode:'login'|'register' }) {
  const [role,setRole]=useState<Exclude<HomeloRole, 'ADMIN'>>('TENANT')
  const [fullName,setFullName]=useState('')
  const [email,setEmail]=useState('')
  const [password,setPassword]=useState('')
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
          throw new Error('Homelo account service is unavailable. Please ensure the backend and database are running.')
        }
        throw new Error('Homelo received an invalid response. Please try again shortly.')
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
      if (!token || !user) throw new Error('Homelo received an invalid account response. Please try again.')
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
        ? 'Homelo could not reach the account service. Please try again shortly.'
        : requestError instanceof Error
          ? requestError.message
          : 'Unable to connect to Homelo.')
    } finally {
      setLoading(false)
    }
  }
  return (
    <main className="grid min-h-[calc(100vh-80px)] place-items-center px-5 py-12">
      <div className="w-full max-w-md rounded-3xl border border-[#cce5e3] bg-white p-7 shadow-[0_20px_60px_rgba(38,70,49,.08)] sm:p-9">
        <Link to="/" className="mb-8 flex items-center gap-2 text-xl font-black text-[#007f79]"><span className="grid h-8 w-8 place-items-center rounded-full bg-[#00b8cf]"><Home size={15}/></span>homelo</Link>
        <h1 className="text-3xl font-black text-[#007f79]">{mode==='login'?'Welcome back':'Create your account'}</h1>
        {mode==='register' && <p className="mt-2 text-sm text-[#748076]">Choose an account type for how you'll use Homelo.</p>}
        <form onSubmit={submit}>
          {mode==='register' && <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3">{([
            ['TENANT','Property seeker'],
            ['LANDLORD','Property owner'],
            ['PROPERTY_SELLER','Property seller'],
            ['REAL_ESTATE_AGENT','Real estate agent'],
            ['REAL_ESTATE_AGENCY','Real estate agency'],
            ['LAND_SELLER','Sell land'],
          ] as const).map(([value,label])=><button type="button" key={value} onClick={()=>setRole(value)} className={`rounded-xl border px-3 py-3 text-xs font-bold ${role===value?'border-[#007f79] bg-[#e5f6f5] text-[#007f79]':'border-[#cce5e3]'}`}>{label}</button>)}</div>}
          {mode==='register' && <label className="mt-5 block text-sm font-bold">Your name<input required minLength={2} autoComplete="name" value={fullName} onChange={(event)=>setFullName(event.target.value)} className="mt-2 w-full rounded-xl border border-[#cce5e3] px-4 py-3"/></label>}
          <label className="mt-5 block text-sm font-bold">Email<input required type="email" autoComplete="email" autoCapitalize="none" value={email} onChange={(event)=>setEmail(event.target.value)} className="mt-2 w-full rounded-xl border border-[#cce5e3] px-4 py-3"/></label>
          <label className="mt-4 block text-sm font-bold">Password<input required minLength={mode==='register'?10:1} autoComplete={mode==='register'?'new-password':'current-password'} type="password" value={password} onChange={(event)=>setPassword(event.target.value)} className="mt-2 w-full rounded-xl border border-[#cce5e3] px-4 py-3"/>{mode==='register'&&<span className="mt-1 block text-xs font-normal text-[#748076]">Use at least 10 characters. Your account is saved securely.</span>}</label>
          {error&&<p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <button disabled={loading} className="mt-6 w-full rounded-xl bg-[#007f79] py-4 font-bold text-white disabled:opacity-60">{loading?'Please wait...':mode==='login'?'Log in':'Create account'}</button>
        </form>
        <p className="mt-5 text-center text-sm text-[#748076]">{mode==='login'?<>New to Homelo? <Link to="/register" className="font-bold text-[#007f79]">Sign up</Link></>:<>Already have an account? <Link to="/login" className="font-bold text-[#007f79]">Log in</Link></>}</p>
      </div>
    </main>
  )
}
