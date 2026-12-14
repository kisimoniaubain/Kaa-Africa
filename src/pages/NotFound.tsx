import { Link } from 'react-router-dom'

export function NotFound() {
  return (
    <main className="grid min-h-[60vh] place-items-center text-center">
      <div>
        <h1 className="text-5xl font-normal">404</h1>
        <p className="mt-3 text-[#64748B]">This page could not be found.</p>
        <Link to="/" className="mt-6 inline-block rounded-xl bg-[#B71C1C] px-5 py-3 font-normal text-white">
          Go home
        </Link>
      </div>
    </main>
  )
}
