; "Start with Windows" (set from the app's menu) would otherwise keep pointing at a removed app.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "local.worship-lyrics.ndi"
  ${endIf}
!macroend
