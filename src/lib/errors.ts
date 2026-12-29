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
      case 'invite_not_found':
        return 'Inbjudan hittades inte. Den kan ha tagits bort.'
      case 'already_joined':
        return 'Personen har redan gått med.'
      case 'child_not_found':
        return 'Barnet hittades inte.'
      case 'device_revoked':
        return 'Den här enheten är inte längre barnens enhet.'
      case 'no_pin':
        return 'Det här barnet har ingen PIN-kod ännu. Be en vuxen sätta en.'
      case 'wrong_device':
        return 'Den här enheten hör till ett annat barn.'
      case 'invalid_url':
        return 'Det där ser inte ut som en webbadress. Den ska börja med https://'
      case 'blocked_url':
        return 'Den adressen kan inte hämtas.'
      case 'fetch_failed':
        return 'Sidan kunde inte hämtas. Kontrollera länken och försök igen.'
      case 'too_large':
        return 'Sidan är för stor för att läsas.'
      case 'no_recipe':
        return 'Sidan har ingen receptinformation som Fammis kan läsa. Prova en annan receptsida, klistra in receptet som JSON eller skriv in det själv.'
      case 'google_not_configured':
        return 'Google Drive är inte inställt än. Följ guiden docs/google-drive-setup.md.'
      case 'google_bad_key':
      case 'google_auth_failed':
        return 'Fammis kunde inte logga in hos Google. Kontrollera tjänstekontots nyckel.'
      case 'google_not_found':
      case 'google_forbidden':
        return 'Fammis hittar inte Drive-mappen. Kontrollera mappens ID och att mappen är delad med tjänstekontot som Redigerare.'
      case 'google_drive_error':
      case 'google_too_large':
        return 'Något gick fel hos Google Drive. Försök igen.'
      case 'missing_folders':
        return 'Skapa undermapparna Importerat och Fel i inkorgsmappen på Drive (se guiden).'
      case 'links_file_missing':
        return 'Filen new-instagram-links.txt finns inte i inkorgsmappen på Drive. Ladda upp en tom textfil med det namnet (se guiden).'
      case 'links_file_wrong_type':
        return 'new-instagram-links.txt måste vara en vanlig textfil, inte ett Google-dokument.'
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
    case '42501':
      return 'Du har inte behörighet att göra det.'
    case 'PGRST301':
    case 'session_not_found':
    case 'refresh_token_not_found':
      return 'Din inloggning har gått ut. Logga in igen.'
    case '23505':
      return 'Det finns redan.'
    case '23514':
      return 'Något av fälten har ett ogiltigt värde.'
  }

  // Offline: browsers and Supabase report this in different ways
  // ("Failed to fetch" in Chrome, "Load failed" in Safari, "NetworkError" in Firefox).
  const message = (error as { message?: string } | null)?.message ?? ''
  if (
    error instanceof TypeError ||
    /failed to fetch|load failed|networkerror|network request failed/i.test(message) ||
    (typeof navigator !== 'undefined' && !navigator.onLine)
  ) {
    return 'Ingen kontakt med servern. Kontrollera internetanslutningen.'
  }
  return 'Något gick fel. Försök igen.'
}
