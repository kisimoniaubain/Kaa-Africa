import { Link } from 'react-router-dom'

export function NotFound() {
  return (
    <main className="grid min-h-[60vh] place-items-center text-center">
      <div>
        <h1 className="text-5xl font-black">404</h1>
        <p className="mt-3 text-[#748076]">This page could not be found.</p>
        <Link to="/" className="mt-6 inline-block rounded-xl bg-[#007f79] px-5 py-3 font-bold text-white">
          Go home
        </Link>
      </div>
    </main>
  )
}
