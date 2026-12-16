import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'
import { Logo } from '../ui/Logo'

function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="max-w-[42rem] mx-auto px-xl py-2xl font-body text-body-md text-on-surface bg-surface min-h-screen flex flex-col gap-md">
      <Link to="/login" aria-label="Saadhana Diary" className="w-fit">
        <Logo size={48} />
      </Link>
      <h1 className="font-headline text-headline-lg">{title}</h1>
      <p className="text-on-surface-variant">Saadhana Diary. Last updated 12 December 2026.</p>
      {children}
      <p>
        <Link to="/login" className="underline text-primary">
          Back to Saadhana Diary
        </Link>
      </p>
    </main>
  )
}
const H2 = ({ children }: { children: ReactNode }) => <h2 className="font-title text-title-md mt-md">{children}</h2>

export function Privacy() {
  return (
    <Page title="Privacy Policy">
      <H2>What we collect</H2>
      <p>
        When you sign in with Google we receive your name, email address and basic profile details. We also store what you enter in the
        diary: your profile, sadhanas, sankalpas, practice logs, entries and any background image you upload.
      </p>
      <p>
        If you type a town that is not on our list, that name is sent to Open-Meteo to find it. If you choose “Use my location”, approximate
        coordinates are saved in your profile.
      </p>
      <H2>Why</H2>
      <p>Only to run your diary and keep it in step across your devices. We do not sell your data or use it for advertising.</p>
      <H2>Where it is kept</H2>
      <p>
        Accounts and diary data are stored with Supabase. The website is hosted by Vercel. A copy is also kept in your browser so the diary
        works offline.
      </p>
      <H2>Your choices</H2>
      <p>From the Profile page you can download your data or delete your account and diary.</p>
      <H2>Contact</H2>
      <p>Write to the support email shown on the Google sign-in screen.</p>
    </Page>
  )
}

export function Terms() {
  return (
    <Page title="Terms of Service">
      <p>Saadhana Diary is a personal practice diary, provided free and as is, without guarantees.</p>
      <p>
        Use it only for lawful purposes and only with your own account. Tithi and timing calculations may differ from your tradition’s
        panchang, so please check important dates.
      </p>
      <p>
        Keep your own copy of anything important. You can delete your account at any time from the Profile page. These terms may be updated
        on this page.
      </p>
    </Page>
  )
}
