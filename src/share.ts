import { toast } from '@/components/liquid-glass/glass-toast'

/** Opens the phone's share sheet (WhatsApp, etc.); without one, copies the text. */
export async function shareText(text: string) {
  try {
    if (navigator.share) await navigator.share({ text })
    else {
      await navigator.clipboard.writeText(text)
      toast.success('Mensaje copiado', { description: 'Pegalo en el grupo' })
    }
  } catch {
    /* the person closed the share sheet */
  }
}
