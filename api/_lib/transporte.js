// Transporte SMTP del reporte mensual.
//  · Producción: Gmail con contraseña de aplicación (GMAIL_USER, GMAIL_APP_PASSWORD), nunca expuestas al navegador.
//  · Desarrollo local: REPORTE_SMTP=simulado no contacta ningún servidor de correo; acepta el mensaje y, si se
//    define REPORTE_SMTP_DIR, guarda allí el PDF adjunto para revisarlo. El modo simulado se rechaza en Vercel.
import nodemailer from 'nodemailer'
import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

export const modoSimulado = (env = process.env) => env.REPORTE_SMTP === 'simulado' && !env.VERCEL

/** Variables que faltan para poder enviar (vacío = listo). */
export function faltantesSmtp(env = process.env) {
  if (modoSimulado(env)) return []
  return ['GMAIL_USER', 'GMAIL_APP_PASSWORD'].filter((k) => !env[k])
}

export function crearTransporte(env = process.env) {
  if (env.REPORTE_SMTP === 'simulado' && env.VERCEL) throw new Error('smtp_simulado_en_vercel')
  if (modoSimulado(env)) {
    return {
      async sendMail(mensaje) {
        if (env.REPORTE_SMTP_DIR) {
          await mkdir(env.REPORTE_SMTP_DIR, { recursive: true })
          for (const adjunto of mensaje.attachments ?? []) await writeFile(path.join(env.REPORTE_SMTP_DIR, path.basename(adjunto.filename)), adjunto.content)
        }
        return { accepted: [mensaje.to], rejected: [], messageId: `<simulado-${randomUUID()}@pagos-castillo.local>` }
      },
    }
  }
  return nodemailer.createTransport({
    service: 'gmail',
    auth: { user: env.GMAIL_USER, pass: String(env.GMAIL_APP_PASSWORD).replace(/\s+/g, '') },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  })
}
