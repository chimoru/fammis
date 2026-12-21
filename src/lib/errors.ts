import { FunctionError } from './functions.ts'

// Translates technical errors to Swedish messages for the user.
export function errorMessage(error: unknown): string {
  if (error instanceof FunctionError) {
    switch (error.code) {
      case 'email_exists':
        return 'Det finns redan ett konto med den e-postadressen.'
      case 'not_parent':
        return 'Bara vuxna kan göra det här.'
      case 'invalid_input':
        return 'Kontrollera uppgifterna och försök igen.'
      case 'rate_limited':
        return 'För många mejl har skickats just nu. Vänta en stund och försök igen.'
      case 'email_not_authorized':
        return 'Supabase får inte skicka mejl till den adressen ännu (e-postinställningarna behöver ses över).'
      case 'invite_failed':
        return 'Inbjudan kunde inte skickas. Försök igen.'
      case 'child_not_found':
        return 'Barnet hittades inte.'
      case 'device_revoked':
        return 'Den här enheten är inte längre barnens enhet.'
      case 'no_pin':
        return 'Det här barnet har ingen PIN-kod ännu. Be en vuxen sätta en.'
      case 'wrong_device':
        return 'Den här enheten hör till ett annat barn.'
      case 'network':
        return 'Ingen kontakt med servern. Kontrollera internetanslutningen.'
      default:
        return 'Något gick fel. Försök igen.'
    }
  }

  const code = (error as { code?: string } | null)?.code
  switch (code) {
    case 'invalid_credentials':
      return 'Fel e-postadress eller lösenord.'
    case 'email_not_confirmed':
      return 'E-postadressen är inte bekräftad ännu.'
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'För många försök. Vänta en stund och försök igen.'
    case 'weak_password':
      return 'Lösenordet är för svagt. Välj ett längre lösenord.'
    case 'same_password':
      return 'Välj ett annat lösenord än det du hade förut.'
    case 'otp_expired':
      return 'Länken har gått ut eller redan använts. Be om en ny.'
    case 'access_denied':
      return 'Länken fungerar inte längre. Be om en ny.'
    case 'FM001':
      return 'Hittades inte. Den kan ha tagits bort.'
    case 'FM002':
      return 'Uppgiften har redan ändrats. Uppdatera sidan.'
    case 'FM003':
      return 'Den här uppgiften kan bara bockas av på sin dag.'
    case 'FM004':
      return 'Veckan är inte slut än.'
    case 'FM005':
      return 'Veckan är redan stängd.'
    case 'FM006':
      return 'Veckopeng är inte påslagen för det här barnet.'
    case '23505':
      return 'Det finns redan.'
    case '23514':
      return 'Något av fälten har ett ogiltigt värde.'
  }

  if (error instanceof TypeError) {
    return 'Ingen kontakt med servern. Kontrollera internetanslutningen.'
  }
  return 'Något gick fel. Försök igen.'
}
