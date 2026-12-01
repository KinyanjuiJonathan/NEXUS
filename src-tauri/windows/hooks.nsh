; A second Start-menu entry that opens NEXUS with the Auto Typer alone.
; Searching for "Auto Typer" in Windows finds it.

!macro NSIS_HOOK_POSTINSTALL
  CreateShortcut "$SMPROGRAMS\NEXUS Auto Typer.lnk" "$INSTDIR\${MAINBINARYNAME}.exe" "--typer" "$INSTDIR\${MAINBINARYNAME}.exe" 0
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  Delete "$SMPROGRAMS\NEXUS Auto Typer.lnk"
!macroend
