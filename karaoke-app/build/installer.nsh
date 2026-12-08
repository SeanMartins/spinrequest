; SpinRequest Karaoke — passi extra dell'installer Windows (electron-builder, NSIS: "nsis.include").
; Preinstalla uBlock Origin Lite, l'estensione ufficiale di Raymond Hill (gorhill), in Chrome ed Edge.
; Metodo ufficiale dei browser ("estensioni esterne" da registro, HKCU: non servono i permessi di amministratore):
; al successivo avvio Chrome/Edge mostrano "Nuova estensione aggiunta" e l'utente clicca "Attiva".
; Il browser la scarica dal proprio negozio ufficiale e la aggiorna da solo: nessun file dell'estensione è nel nostro installer.
;   Chrome Web Store:  ddkjiahejlhfcafbddmgiahcphecmpfh  (uBlock Origin Lite, Raymond Hill)
;   Edge Add-ons:      cimighlppcgcoapaliogpjjdehbnofhn  (uBlock Origin Lite, Raymond Hill)

!define UBOL_CHROME_ID "ddkjiahejlhfcafbddmgiahcphecmpfh"
!define UBOL_EDGE_ID   "cimighlppcgcoapaliogpjjdehbnofhn"

!macro customInstall
  WriteRegStr HKCU "Software\Google\Chrome\Extensions\${UBOL_CHROME_ID}" "update_url" "https://clients2.google.com/service/update2/crx"
  WriteRegStr HKCU "Software\Microsoft\Edge\Extensions\${UBOL_EDGE_ID}" "update_url" "https://edge.microsoft.com/extensionwebstorebase/v1/crx"
!macroend

!macro customUnInstall
  ; Togliamo solo la nostra "proposta" di installazione: se l'utente ha già attivato l'estensione, resta nel browser.
  DeleteRegKey HKCU "Software\Google\Chrome\Extensions\${UBOL_CHROME_ID}"
  DeleteRegKey HKCU "Software\Microsoft\Edge\Extensions\${UBOL_EDGE_ID}"
!macroend
