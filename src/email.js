// Envio de e-mail pelo Brevo, por HTTPS: o plano gratuito do Render bloqueia as portas de SMTP.
//   BREVO_API_KEY    chave da conta do Brevo
//   EMAIL_REMETENTE  endereço cadastrado lá como remetente
//   EMAIL_TESTE=console  só no seu computador: escreve o e-mail no terminal em vez de enviar
const ENDERECO = 'https://api.brevo.com/v3/smtp/email'

const emTeste = () => process.env.EMAIL_TESTE === 'console'

export const emailConfigurado = () =>
    emTeste() || Boolean(process.env.BREVO_API_KEY && process.env.EMAIL_REMETENTE)

/** Lança erro se o e-mail não sair. */
export async function enviarEmail({ para, assunto, texto }) {
    if (emTeste()) {
        console.log(`[e-mail de teste] para ${para} | ${assunto}\n${texto}`)
        return
    }
    const resposta = await fetch(ENDERECO, {
        method: 'POST',
        headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
            sender: { name: 'Jornada Bíblica', email: process.env.EMAIL_REMETENTE },
            to: [{ email: para }],
            subject: assunto,
            textContent: texto
        }),
        signal: AbortSignal.timeout(10000)
    })
    if (!resposta.ok) throw new Error(`o Brevo respondeu ${resposta.status}`)
}
