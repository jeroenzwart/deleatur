import { I18n } from 'i18n-js'
import translations from './translations.json'

const i18n = new I18n(translations)

export function navigation() {
  return [i18n.t('nav.home'), i18n.t('nav.account')]
}

export function orderLines(orders) {
  if (orders.length === 0) {
    return [i18n.t('orders.empty')]
  }

  return orders.map(order => {
    const status = i18n.t(`orders.status.${order.status}`)

    return `${order.number}: ${status}`
  })
}

export function heading(date) {
  const day = i18n.t('date.day_names')[date.getDay()]

  return `${i18n.t('orders.title')}, ${day}`
}
