import { defineRelations } from "drizzle-orm";
import * as schema from "./schema.ts";

export const relations = defineRelations(schema, (r) => ({
    proposals: {
        client: r.one.clients({
            from: r.proposals.clientId,
            to: r.clients.id,
        }),
        items: r.many.proposalItems({
            from: r.proposals.id,
            to: r.proposalItems.proposalId,
        }),
        lead: r.one.leads({
            from: r.proposals.leadId,
            to: r.leads.id,
        }),
        views: r.many.proposalViews({
            from: r.proposals.id,
            to: r.proposalViews.proposalId,
        }),
        contacts: r.many.proposalContacts({
            from: r.proposals.id,
            to: r.proposalContacts.proposalId,
        }),
        contracts: r.many.contracts({
            from: r.proposals.id,
            to: r.contracts.proposalId,
        }),
        plan: r.one.plans({
            from: r.proposals.id,
            to: r.plans.proposalId,
        }),
        receivables: r.many.receivables({
            from: r.proposals.id,
            to: r.receivables.proposalId,
        }),
    },
    plans: {
        client: r.one.clients({
            from: r.plans.clientId,
            to: r.clients.id,
            optional: false,
        }),
        proposal: r.one.proposals({
            from: r.plans.proposalId,
            to: r.proposals.id,
        }),
        receivables: r.many.receivables({
            from: r.plans.id,
            to: r.receivables.planId,
        }),
    },
    receivables: {
        client: r.one.clients({
            from: r.receivables.clientId,
            to: r.clients.id,
            optional: false,
        }),
        proposal: r.one.proposals({
            from: r.receivables.proposalId,
            to: r.proposals.id,
        }),
        plan: r.one.plans({
            from: r.receivables.planId,
            to: r.plans.id,
        }),
    },
    expenses: {
        series: r.one.expenseSeries({
            from: r.expenses.seriesId,
            to: r.expenseSeries.id,
        }),
    },
    expenseSeries: {
        expenses: r.many.expenses({
            from: r.expenseSeries.id,
            to: r.expenses.seriesId,
        }),
    },
    contracts: {
        proposal: r.one.proposals({
            from: r.contracts.proposalId,
            to: r.proposals.id,
        }),
    },
    proposalViews: {
        proposal: r.one.proposals({
            from: r.proposalViews.proposalId,
            to: r.proposals.id,
        }),
    },
    proposalContacts: {
        proposal: r.one.proposals({
            from: r.proposalContacts.proposalId,
            to: r.proposals.id,
        }),
    },
    proposalItems: {
        proposal: r.one.proposals({
            from: r.proposalItems.proposalId,
            to: r.proposals.id,
        })
    },
    leads: {
        contacts: r.many.leadContacts({
            from: r.leads.id,
            to: r.leadContacts.leadId,
        }),
        proposals: r.many.proposals({
            from: r.leads.id,
            to: r.proposals.leadId,
        }),
        batch: r.one.prospectingBatches({
            from: r.leads.batchId,
            to: r.prospectingBatches.id,
        }),
        client: r.one.clients({
            from: r.leads.clientId,
            to: r.clients.id,
        }),
    },
    prospectingBatches: {
        leads: r.many.leads({
            from: r.prospectingBatches.id,
            to: r.leads.batchId,
        }),
    },
    clients: {
        proposals: r.many.proposals({
            from: r.clients.id,
            to: r.proposals.clientId,
        }),
        leads: r.many.leads({
            from: r.clients.id,
            to: r.leads.clientId,
        }),
        plans: r.many.plans({
            from: r.clients.id,
            to: r.plans.clientId,
        }),
    },
    leadContacts: {
        lead: r.one.leads({
            from: r.leadContacts.leadId,
            to: r.leads.id,
        }),
    },
}))