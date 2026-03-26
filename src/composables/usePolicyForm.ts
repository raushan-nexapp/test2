//  Copyright © 2024-2026 Nexapp Technologies Pvt Ltd. All rights reserved.

import type { Ref } from 'vue'
import { computed, ref, watch } from 'vue'
import type { Policy } from '@/composables/useMwan'
import { useI18n } from 'vue-i18n'

export class Gateway {
  id: string
  weight: string

  constructor(id: string = '', weight: string = '100') {
    this.id = id
    this.weight = weight
  }
}

export enum PolicyOptions {
  BALANCE = 'balance',
  BACKUP = 'backup',
  CUSTOM = 'custom'
}


const radioSelections = [
  { id: PolicyOptions.BALANCE, label: 'standalone.multi_wan.behave_picker.balance' },
  { id: PolicyOptions.BACKUP, label: 'standalone.multi_wan.behave_picker.backup' },
  { id: PolicyOptions.CUSTOM, label: 'standalone.multi_wan.behave_picker.custom' }
]

export function usePolicyForm(policy: Ref<Policy | undefined>) {
  const { t } = useI18n()

  /* ---------------- FORM FIELDS ---------------- */
  const label = ref('')
  const selection = ref<PolicyOptions>(PolicyOptions.BALANCE)
  const priorities = ref([[new Gateway(), new Gateway()]])

  /* 🔹 NEW FIELDS */
  const interval = ref('5')
  const trackingIp = ref('')
  const trackingMethod = ref<'ping' | 'http'>('ping')
  const metric = ref('10')


  /* ---------------- EDIT MODE ---------------- */
  watch(policy, () => {
    if (!policy.value) return

    label.value = policy.value.label ?? ''

    const metrics = Object.values(policy.value.members)
      .flat()
      .map((m) => m.metric)

    if (metrics.every((m) => m === metrics[0])) {
      selection.value = PolicyOptions.BALANCE
    } else if (metrics.every((m, i, a) => a.indexOf(m) === i)) {
      selection.value = PolicyOptions.BACKUP
    } else {
      selection.value = PolicyOptions.CUSTOM
    }

    priorities.value = []
    Object.values(policy.value.members).forEach((members, index) => {
      priorities.value[index] = members.map(
        (m) => new Gateway(m.interface, String(m.weight))
      )
    })
  })

  /* ---------------- SELECTION LOGIC ---------------- */
  watch(selection, (value) => {
    if (value === PolicyOptions.BACKUP) {
      priorities.value = priorities.value.flat().map((g) => [g])
      while (priorities.value.length < 2) {
        priorities.value.push([new Gateway()])
      }
    }
    else if (value === PolicyOptions.BALANCE) {
      const flattened = priorities.value.flat()
      // ✅ ensure index 0 ALWAYS exists
      priorities.value = [flattened.length ? flattened : [new Gateway()]]
      // while (priorities.value[0].length < 2) {
      //   priorities.value[0].push(new Gateway())
      // }
    } else {
      priorities.value = priorities.value
        .map((p) => p.filter((g) => g.id))
        .filter((p) => p.length > 0)

      if (!priorities.value.length) {
        priorities.value = [[new Gateway()]]
      }
    }
  })

  const isTrashButtonDisabled = computed(() => {
    if (selection.value === PolicyOptions.BALANCE) {
      return (priorities.value[0]?.length ?? 0) < 3
    }
    if (selection.value === PolicyOptions.BACKUP) {
      return priorities.value.length < 3
    }
    return false
  })

  const policyOptionSelection = radioSelections.map((r) => ({
    ...r,
    label: t(r.label)
  }))

  function removePriority(pIndex: number, gIndex: number) {
    priorities.value[pIndex]?.splice(gIndex, 1)
    priorities.value = priorities.value.filter((p) => p.length)
  }

  function addPriority() {
    priorities.value.push([new Gateway()])
  }

  function addGateway(priorityIndex: number) {
    priorities.value[priorityIndex]?.push(new Gateway())
  }

  function cleanForm() {
    label.value = ''
    selection.value = PolicyOptions.BALANCE
    priorities.value = [[new Gateway(), new Gateway()]]
    interval.value = "5"
    trackingIp.value = ''
    trackingMethod.value = 'ping'
    metric.value = "10"
  }

  return {
    label,
    selection,
    priorities,
    interval,
    trackingIp,
    trackingMethod,
    metric,
    policyOptionSelection,
    isTrashButtonDisabled,
    removePriority,
    addPriority,
    addGateway,
    cleanForm
  }
}
