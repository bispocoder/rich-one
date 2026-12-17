import { Camera } from 'lucide-react'
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input } from '@/components/ui/Field'
import { Spinner } from '@/components/ui/Spinner'
import { useAuth } from '@/contexts/AuthContext'
import { squareResize } from '@/lib/image'
import { errorMessage, supabase } from '@/lib/supabase'

type Status = { tone: 'success' | 'error'; msg: string } | null
const MAX_BYTES = 8 * 1024 * 1024

export function ProfilePage() {
  const { user, profile, refreshProfile } = useAuth()
  const fileRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [status, setStatus] = useState<Status>(null)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [password, setPassword] = useState('')
  const [pwStatus, setPwStatus] = useState<Status>(null)
  const [pwSaving, setPwSaving] = useState(false)

  useEffect(() => { setName(profile?.full_name ?? ''); setPhone(profile?.phone ?? '') }, [profile])

  const dirty = (name.trim() || null) !== (profile?.full_name ?? null) || (phone.trim() || null) !== (profile?.phone ?? null)

  async function saveProfile(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    setSaving(true)
    const { error } = await supabase.from('profiles').update({ full_name: name.trim() || null, phone: phone.trim() || null }).eq('id', user.id)
    setSaving(false)
    if (error) return setStatus({ tone: 'error', msg: errorMessage(error) })
    setStatus({ tone: 'success', msg: 'Perfil atualizado.' })
    await refreshProfile()
  }

  async function onPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !user) return
    if (!file.type.startsWith('image/')) return setStatus({ tone: 'error', msg: 'Escolha um arquivo de imagem (PNG, JPG ou WebP).' })
    if (file.size > MAX_BYTES) return setStatus({ tone: 'error', msg: 'A imagem pode ter no máximo 8 MB.' })
    setUploading(true)
    setStatus(null)
    try {
      const blob = await squareResize(file)
      const path = `${user.id}/${Date.now()}.webp`
      const { error: upErr } = await supabase.storage.from('avatars').upload(path, blob, { contentType: 'image/webp', cacheControl: '31536000' })
      if (upErr) throw upErr
      const old = profile?.avatar_path
      const { error } = await supabase.from('profiles').update({ avatar_path: path }).eq('id', user.id)
      if (error) throw error
      if (old) await supabase.storage.from('avatars').remove([old])
      await refreshProfile()
      setStatus({ tone: 'success', msg: 'Foto atualizada.' })
    } catch (err) {
      setStatus({ tone: 'error', msg: errorMessage(err) })
    } finally {
      setUploading(false)
    }
  }

  async function removePhoto() {
    if (!user || !profile?.avatar_path) return
    setUploading(true)
    const old = profile.avatar_path
    const { error } = await supabase.from('profiles').update({ avatar_path: null }).eq('id', user.id)
    if (!error) await supabase.storage.from('avatars').remove([old])
    await refreshProfile()
    setUploading(false)
    if (error) setStatus({ tone: 'error', msg: errorMessage(error) })
  }

  async function savePassword(e: FormEvent) {
    e.preventDefault()
    setPwSaving(true)
    const { error } = await supabase.auth.updateUser({ password })
    setPwSaving(false)
    if (error) return setPwStatus({ tone: 'error', msg: errorMessage(error) })
    setPassword('')
    setPwStatus({ tone: 'success', msg: 'Senha alterada.' })
  }

  return (
    <div className="stagger max-w-2xl space-y-4">
      <Card className="p-6">
        <div className="flex flex-wrap items-center gap-5">
          <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading}
            className="group relative rounded-full focus-visible:outline-offset-4" aria-label="Alterar foto de perfil">
            <Avatar name={profile?.full_name || user?.email} path={profile?.avatar_path} className="size-20 text-xl" />
            <span className="absolute inset-0 grid place-items-center rounded-full bg-black/55 text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100">
              {uploading ? <Spinner className="size-4" /> : <Camera className="size-4" strokeWidth={1.5} />}
            </span>
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-light tracking-tight">{profile?.full_name || 'Sem nome'}</p>
            <p className="truncate text-[13px] text-fg-muted">{user?.email}</p>
            <div className="mt-3 flex gap-2">
              <Button type="button" size="sm" variant="secondary" loading={uploading} onClick={() => fileRef.current?.click()}>
                {profile?.avatar_path ? 'Trocar foto' : 'Enviar foto'}
              </Button>
              {profile?.avatar_path && <Button type="button" size="sm" variant="ghost" disabled={uploading} onClick={() => void removePhoto()}>Remover</Button>}
            </div>
          </div>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => void onPhoto(e)} />
        </div>

        <form onSubmit={saveProfile} className="mt-8 space-y-5">
          {status && <Alert tone={status.tone}>{status.msg}</Alert>}
          <div className="grid gap-5 sm:grid-cols-2">
            <Input label="Nome completo" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
            <Input label="Telefone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} />
          </div>
          <div className="flex justify-end"><Button type="submit" loading={saving} disabled={!dirty}>Salvar</Button></div>
        </form>
      </Card>

      <Card className="p-6">
        <p className="text-[15px]">Senha</p>
        <form onSubmit={savePassword} className="mt-5 flex flex-wrap items-end gap-3">
          <div className="min-w-56 flex-1">
            <Input label="Nova senha" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} hint="Mínimo de 8 caracteres." />
          </div>
          <Button type="submit" variant="secondary" className="mb-6" loading={pwSaving} disabled={password.length < 8}>Alterar senha</Button>
        </form>
        {pwStatus && <Alert tone={pwStatus.tone}>{pwStatus.msg}</Alert>}
      </Card>
    </div>
  )
}
