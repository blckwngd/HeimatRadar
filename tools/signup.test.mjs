// Tests für den Anmeldeschluss (signup.js, markets.mjs).
//
// Aufruf: node --test tools/signup.test.mjs

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateMarket } from '../agents/markets.mjs'

const { signupState } = globalThis.HR_SIGNUP
const M = { date: '05.06.2027', signup_until: '30.05.2027', signup_open: true }
const at = (iso) => Date.parse(iso)

test('der letzte Tag zählt mit, in deutscher Zeit', () => {
  assert.equal(signupState(M, at('2027-05-30T23:59:00+02:00')).open, true)
  assert.deepEqual(signupState(M, at('2027-05-31T00:01:00+02:00')), { open: false, reason: 'deadline', until: '30.05.2027' })
  // Winterzeit
  assert.equal(signupState({ ...M, signup_until: '31.01.2027' }, at('2027-01-31T23:59:00+01:00')).open, true)
  assert.equal(signupState({ ...M, signup_until: '31.01.2027' }, at('2027-02-01T00:01:00+01:00')).open, false)
})

test('ohne Anmeldeschluss gilt der Tag des Flohmarkts', () => {
  for (const signup_until of [undefined, '', null]) {
    assert.deepEqual(signupState({ ...M, signup_until }, at('2027-06-05T20:00:00+02:00')), { open: true, reason: null, until: '' })
    assert.equal(signupState({ ...M, signup_until }, at('2027-06-06T00:01:00+02:00')).reason, 'over')
  }
})

test('der Schalter schließt früher, öffnet aber nicht nach der Frist', () => {
  assert.equal(signupState({ ...M, signup_open: false }, at('2027-05-01T12:00:00Z')).reason, 'switch')
  assert.equal(signupState({ ...M, signup_open: false }, at('2027-06-01T12:00:00Z')).reason, 'deadline')
  assert.equal(signupState(null).open, true, 'ohne Auskunft offen')
})

const NOW = new Date('2027-01-15T12:00:00Z')
const GOOD = {
  name: 'Markt', city: 'Engers', zip: '56566', date: '2027-06-12', time_from: '09:00', time_to: '16:00',
  contact_email: 'info@example.org', contact_phone: '01234 567890', controller: 'Verein e.V.',
}
const check = (signup_until, more = {}, before) => validateMarket({ ...GOOD, signup_until, ...more }, NOW, before)

test('Angabe ist freiwillig und wird vereinheitlicht', () => {
  assert.equal(validateMarket(GOOD, NOW).value.signup_until, '')
  assert.equal(check('').value.signup_until, '')
  assert.equal(check('2027-06-05').value.signup_until, '05.06.2027')
  assert.equal(check('2027-06-12').ok, true, 'am Tag selbst')
  assert.equal(check('2027-01-15').ok, true, 'heute')
})

test('unmögliche Angaben', () => {
  assert.equal(check('2027-06-13').errors.signup_until, 'after_event')
  assert.equal(check('2027-02-31').errors.signup_until, 'invalid')
  assert.equal(check('<b>').errors.signup_until, 'invalid')
  assert.equal(check('2027-01-14').errors.signup_until, 'past')
})

test('abgelaufen darf stehen bleiben, aber nicht für einen neuen Termin', () => {
  const before = { date: '12.06.2027', signup_until: '10.01.2027' }
  assert.equal(check('2027-01-10', {}, before).ok, true)
  assert.equal(check('2027-01-10', { date: '2028-06-10' }, before).errors.signup_until, 'past')
  assert.equal(check('2027-01-11', {}, before).errors.signup_until, 'past')
})
