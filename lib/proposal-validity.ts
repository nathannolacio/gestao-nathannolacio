// Validade da proposta: 7 dias corridos a partir do envio. Só informa, não bloqueia a aprovação.
const PROPOSAL_VALIDITY_DAYS = 7;
// Propostas enviadas ANTES da regra entrar no ar ficam com a validade em aberto (decisão de 02/11/2026: as 2 já
// enviadas não ganham prazo depois de o cliente ter recebido o link).
const VALIDITY_STARTS_AT = new Date("2026-11-02T16:30:00Z");

// Momento em que a proposta vence, ou nulo se ela não tem prazo.
export function validUntil(sentAt: Date) {
    if (sentAt < VALIDITY_STARTS_AT) return null;
    return new Date(sentAt.getTime() + PROPOSAL_VALIDITY_DAYS * 86_400_000);
}
