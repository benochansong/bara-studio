Unicode True
RequestExecutionLevel user
!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "WordFunc.nsh"
!include "LogicLib.nsh"
!include "nsDialogs.nsh"
!include "x64.nsh"
Name "BARA STUDIO"
OutFile "${DEST}"
InstallDir "$LOCALAPPDATA\Programs\BARA STUDIO"
SetCompressor zlib
SetDatablockOptimize on
ShowInstDetails show
ShowUninstDetails show
VIProductVersion "${NUMERIC}"
VIAddVersionKey "ProductName" "BARA STUDIO"
VIAddVersionKey "FileDescription" "BARA STUDIO Setup"
VIAddVersionKey "FileVersion" "${VER}"
VIAddVersionKey "ProductVersion" "${VER}"
VIAddVersionKey "LegalCopyright" "See third-party notices"
!define MUI_ICON "${BASE}\build\icons\icon.ico"
!define MUI_UNICON "${BASE}\build\icons\icon.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "BARA STUDIO  ${VER}"
!define MUI_WELCOMEPAGE_TEXT "$(Welcome)"
!insertmacro MUI_PAGE_WELCOME
!define MUI_PAGE_HEADER_TEXT "$(Notices)"
!define MUI_LICENSEPAGE_TEXT_TOP "$(Notices)"
!define MUI_LICENSEPAGE_TEXT_BOTTOM "$(Read)"
!define MUI_LICENSEPAGE_BUTTON "$(NextStep)"
!insertmacro MUI_PAGE_LICENSE "${NOTICE}"
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE CheckFolder
!insertmacro MUI_PAGE_DIRECTORY
Page custom Options SaveOptions
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_FUNCTION StartEditor
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_UNPAGE_FINISH
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Korean"
!insertmacro MUI_RESERVEFILE_LANGDLL
!macro Msg key en ko
 LangString ${key} ${LANG_ENGLISH} "${en}"
 LangString ${key} ${LANG_KOREAN} "${ko}"
!macroend
!insertmacro Msg Welcome "Install, upgrade or repair the Windows x64 preview for your account. Close BARA STUDIO first. Projects and preferences are kept." "현재 계정에 Windows x64 시험판을 설치하거나 업그레이드 또는 복구합니다. 먼저 BARA STUDIO를 닫아 주세요. 프로젝트와 설정은 유지됩니다."
!insertmacro Msg Notices "Third-party notices" "제3자 소프트웨어 고지"
!insertmacro Msg Read "Review the notices before continuing. This is a local test build." "계속하기 전에 고지를 확인하세요. 이 버전은 로컬 시험용입니다."
!insertmacro Msg NextStep "Next >" "다음 >"
!insertmacro Msg Choose "Installation options" "설치 옵션"
!insertmacro Msg Desk "Create desktop shortcut" "바탕화면 바로가기 만들기"
!insertmacro Msg Menu "Create Start menu shortcuts" "시작 메뉴에 등록"
!insertmacro Msg Assoc "Add to Open with for .barastudio projects" ".barastudio 프로젝트의 연결 프로그램으로 등록"
!insertmacro Msg Korean "Start in Korean on first launch" "처음 실행할 때 앱을 한국어로 표시"
!insertmacro Msg Bad "Use an empty, writable local folder or your existing installation. Check free space and close the editor. Downgrades are blocked." "비어 있는 쓰기 가능한 로컬 폴더나 기존 설치 경로를 사용하세요. 디스크 공간을 확인하고 앱을 닫으세요. 다운그레이드는 차단됩니다."
!insertmacro Msg un.Bad "Close BARA STUDIO and check the installation directory." "BARA STUDIO를 닫고 설치 경로를 확인하세요."
Var Key
Var MenuPath
Var DeskPath
Var QA
Var Box1
Var Box2
Var Box3
Var Box4
Var WantDesk
Var WantMenu
Var WantFile
Var WantKo
Var Existing
Var Answer
!macro locations
 StrCpy $Key "Software\Microsoft\Windows\CurrentVersion\Uninstall\com.bara.studio"
 StrCpy $DeskPath "$DESKTOP\BARA STUDIO.lnk"
 StrCpy $MenuPath "$SMPROGRAMS\BARA STUDIO"
 ${If} $QA == "1"
 StrCpy $Key "Software\BARA Studio\Tests\Install58"
 StrCpy $DeskPath "$INSTDIR\Desktop.lnk"
 StrCpy $MenuPath "$INSTDIR\Menu"
 ${EndIf}
!macroend
Function .onInit
 ${IfNot} ${RunningX64}
 Abort
 ${EndIf}
 SetRegView 64
 SetShellVarContext current
 StrCpy $WantDesk 1
 StrCpy $WantMenu 1
 StrCpy $WantFile 0
 StrCpy $WantKo 0
 StrCpy $QA 0
 ${GetParameters} $0
 ClearErrors
 ${GetOptions} "$0" "/ISOLATEDTEST" $1
 ${IfNot} ${Errors}
 StrCpy $QA 1
 StrCpy $WantFile 1
 ${EndIf}
 !insertmacro locations
 ReadRegStr $Existing HKCU "$Key" "InstallLocation"
 ${If} $Existing != ""
 StrCpy $INSTDIR $Existing
 ReadINIStr $WantDesk "$INSTDIR\studio-install.ini" "Setup" "Desktop"
 ReadINIStr $WantMenu "$INSTDIR\studio-install.ini" "Setup" "Menu"
 ReadINIStr $WantFile "$INSTDIR\studio-install.ini" "Setup" "OpenWith"
 ReadINIStr $WantKo "$INSTDIR\studio-install.ini" "Setup" "Korean"
 ${EndIf}
 IfSilent silent
 !insertmacro MUI_LANGDLL_DISPLAY
 Goto initialized
 silent:
 ${GetParameters} $0
 ClearErrors
 ${GetOptions} "$0" "/KOREAN" $1
 ${IfNot} ${Errors}
 StrCpy $LANGUAGE ${LANG_KOREAN}
 StrCpy $WantKo 1
 ${Else}
 StrCpy $LANGUAGE ${LANG_ENGLISH}
 ${EndIf}
 initialized:
FunctionEnd
!macro unlocked bad
 IfFileExists "$INSTDIR\BARA STUDIO.exe" 0 +5
 System::Call 'kernel32::CreateFileW(w "$INSTDIR\BARA STUDIO.exe", i 0x80000000, i 0, p 0, i 3, i 0, p 0) p.r9'
 StrCmp $9 -1 ${bad}
 System::Call 'kernel32::CloseHandle(p r9)'
 ClearErrors
!macroend
!macro noLink dir bad
 System::Call 'kernel32::GetFileAttributesW(w "${dir}") i.r7'
 ${If} $7 != -1
 IntOp $7 $7 & 0x400
 IntCmp $7 0 +1 ${bad} ${bad}
 ${EndIf}
!macroend
Function CheckFolder
 StrLen $0 $INSTDIR
 IntCmp $0 160 bad +1 bad
 StrCpy $1 $INSTDIR 2
 StrCmp $1 "\\" bad
 StrCpy $1 $INSTDIR 1 1
 StrCmp $1 ":" +1 bad
 ${GetRoot} "$INSTDIR" $0
 StrCmp "$INSTDIR" "$0\" bad
 System::Call 'kernel32::GetDiskFreeSpaceExW(w "$0\", *l .r2, p 0, p 0) i.r3'
 StrCmp $3 0 bad
 System::Int64Op $2 / 1048576
 Pop $2
 IntCmp $2 850 bad bad +1
 !insertmacro noLink "$INSTDIR" bad
 ${If} $Existing != ""
 StrCmp $Existing $INSTDIR +1 bad
 ReadINIStr $1 "$INSTDIR\studio-install.ini" "Setup" "Owner"
 StrCmp $1 "com.bara.studio" +1 bad
 ReadRegStr $1 HKCU "$Key" "DisplayVersion"
 ${VersionCompare} "$1" "${VER}" $2
 StrCmp $2 "1" bad
 !insertmacro unlocked bad
 !include "${CHECKDIRS}"
 ${Else}
 FindFirst $1 $2 "$INSTDIR\*"
 check:
 StrCmp $2 "" empty
 StrCmp $2 "." next
 StrCmp $2 ".." next
 FindClose $1
 Goto bad
 next:
 FindNext $1 $2
 Goto check
 empty:
 FindClose $1
 ${EndIf}
 ClearErrors
 CreateDirectory "$INSTDIR"
 GetTempFileName $3 "$INSTDIR"
 IfErrors bad
 Delete "$3"
 Return
 bad:
 MessageBox MB_ICONSTOP|MB_OK "$(Bad)" /SD IDOK
 SetErrorLevel 2
 Abort
FunctionEnd
Function Options
 !insertmacro MUI_HEADER_TEXT "$(Choose)" "$INSTDIR"
 nsDialogs::Create 1018
 Pop $Answer
 ${NSD_CreateCheckbox} 2u 4u 296u 14u "$(Desk)"
 Pop $Box1
 ${NSD_SetState} $Box1 $WantDesk
 ${NSD_CreateCheckbox} 2u 25u 296u 14u "$(Menu)"
 Pop $Box2
 ${NSD_SetState} $Box2 $WantMenu
 ${NSD_CreateCheckbox} 2u 46u 296u 14u "$(Assoc)"
 Pop $Box3
 ${NSD_SetState} $Box3 $WantFile
 ${NSD_CreateCheckbox} 2u 67u 296u 14u "$(Korean)"
 Pop $Box4
 ${NSD_SetState} $Box4 $WantKo
 ${NSD_CreateLabel} 2u 98u 296u 38u "$INSTDIR"
 Pop $Answer
 nsDialogs::Show
FunctionEnd
Function SaveOptions
 ${NSD_GetState} $Box1 $WantDesk
 ${NSD_GetState} $Box2 $WantMenu
 ${NSD_GetState} $Box3 $WantFile
 ${NSD_GetState} $Box4 $WantKo
FunctionEnd
Function StartEditor
 SetOutPath "$INSTDIR"
 Exec '"$INSTDIR\BARA STUDIO.exe"'
FunctionEnd

Section "BARA STUDIO"
 Call CheckFolder
 !insertmacro locations
 SetOutPath "$INSTDIR"
 SetOverwrite on
 ClearErrors
 File /r "${BASE}\release\win-unpacked\*"
 IfErrors failed
 WriteUninstaller "$INSTDIR\Uninstall BARA STUDIO.exe"
 WriteINIStr "$INSTDIR\studio-install.ini" "Setup" "Owner" "com.bara.studio"
 WriteINIStr "$INSTDIR\studio-install.ini" "Setup" "Location" "$INSTDIR"
 WriteINIStr "$INSTDIR\studio-install.ini" "Setup" "Language" "$LANGUAGE"
 WriteINIStr "$INSTDIR\studio-install.ini" "Setup" "Isolated" "$QA"
 WriteINIStr "$INSTDIR\studio-install.ini" "Setup" "Korean" "$WantKo"
 WriteRegStr HKCU "$Key" "DisplayName" "BARA STUDIO"
 WriteRegStr HKCU "$Key" "DisplayVersion" "${VER}"
 WriteRegStr HKCU "$Key" "InstallLocation" "$INSTDIR"
 WriteRegStr HKCU "$Key" "DisplayIcon" "$INSTDIR\BARA STUDIO.exe,0"
 WriteRegStr HKCU "$Key" "UninstallString" '"$INSTDIR\Uninstall BARA STUDIO.exe"'
 WriteRegDWORD HKCU "$Key" "EstimatedSize" ${SIZE}
 WriteRegDWORD HKCU "$Key" "NoModify" 1
 WriteRegDWORD HKCU "$Key" "NoRepair" 1
 IfErrors failed
 ReadINIStr $2 "$INSTDIR\studio-install.ini" "Setup" "Desktop"
 ${If} $2 == 1
 Delete "$DeskPath"
 ${EndIf}
 ${If} $WantDesk == 1
 IfFileExists "$DeskPath" 0 +2
 StrCpy $WantDesk 0
 ${EndIf}
 ${If} $WantDesk == 1
 CreateShortcut "$DeskPath" "$INSTDIR\BARA STUDIO.exe" "" "$INSTDIR\BARA STUDIO.exe" 0 SW_SHOWNORMAL "" "BARA STUDIO"
 ${EndIf}
 ReadINIStr $2 "$INSTDIR\studio-install.ini" "Setup" "Menu"
 ${If} $2 == 1
 Delete "$MenuPath\BARA STUDIO.lnk"
 Delete "$MenuPath\Uninstall BARA STUDIO.lnk"
 Delete "$MenuPath\BARA STUDIO Help.lnk"
 ${EndIf}
 ${If} $WantMenu == 1
 IfFileExists "$MenuPath\BARA STUDIO.lnk" conflict
 IfFileExists "$MenuPath\BARA STUDIO Help.lnk" conflict
 IfFileExists "$MenuPath\Uninstall BARA STUDIO.lnk" conflict
 CreateDirectory "$MenuPath"
 CreateShortcut "$MenuPath\BARA STUDIO.lnk" "$INSTDIR\BARA STUDIO.exe"
 CreateShortcut "$MenuPath\Uninstall BARA STUDIO.lnk" "$INSTDIR\Uninstall BARA STUDIO.exe"
 CreateShortcut "$MenuPath\BARA STUDIO Help.lnk" "$INSTDIR\BARA STUDIO.exe" "--help-studio"
 Goto shortcuts
 conflict:
 StrCpy $WantMenu 0
 shortcuts:
 ${EndIf}
 StrCpy $4 "Software\Classes"
 ${If} $QA == "1"
 StrCpy $4 "$Key\Classes"
 ${EndIf}
 ${If} $WantFile == 1
 WriteRegStr HKCU "$4\BARAStudio.Project" "" "BARA STUDIO Project"
 WriteRegStr HKCU "$4\BARAStudio.Project\DefaultIcon" "" "$INSTDIR\BARA STUDIO.exe,0"
 WriteRegStr HKCU "$4\BARAStudio.Project\shell\open\command" "" '"$INSTDIR\BARA STUDIO.exe" -- "%1"'
 WriteRegStr HKCU "$4\.barastudio\OpenWithProgids" "BARAStudio.Project" ""
 ${Else}
 ReadINIStr $2 "$INSTDIR\studio-install.ini" "Setup" "OpenWith"
 ${If} $2 == 1
 DeleteRegValue HKCU "$4\.barastudio\OpenWithProgids" "BARAStudio.Project"
 DeleteRegKey HKCU "$4\BARAStudio.Project"
 ${EndIf}
 ${EndIf}
 WriteINIStr "$INSTDIR\studio-install.ini" "Setup" "Desktop" "$WantDesk"
 WriteINIStr "$INSTDIR\studio-install.ini" "Setup" "Menu" "$WantMenu"
 WriteINIStr "$INSTDIR\studio-install.ini" "Setup" "OpenWith" "$WantFile"
 System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
 Goto done
 failed:
 MessageBox MB_ICONSTOP|MB_OK "$(Bad)" /SD IDOK
 SetErrorLevel 3
 Abort
 done:
SectionEnd
Function un.onInit
 SetRegView 64
 SetShellVarContext current
 ReadINIStr $LANGUAGE "$INSTDIR\studio-install.ini" "Setup" "Language"
 ReadINIStr $QA "$INSTDIR\studio-install.ini" "Setup" "Isolated"
 !insertmacro locations
FunctionEnd
Section "Uninstall"
 ReadRegStr $Existing HKCU "$Key" "InstallLocation"
 StrCmp $Existing $INSTDIR +1 bad
 ReadINIStr $1 "$INSTDIR\studio-install.ini" "Setup" "Owner"
 StrCmp $1 "com.bara.studio" +1 bad
 !insertmacro noLink "$INSTDIR" bad
 !include "${CHECKDIRS}"
 !insertmacro unlocked bad
 ReadINIStr $2 "$INSTDIR\studio-install.ini" "Setup" "Desktop"
 ${If} $2 == 1
 Delete "$DeskPath"
 ${EndIf}
 ReadINIStr $2 "$INSTDIR\studio-install.ini" "Setup" "Menu"
 ${If} $2 == 1
 Delete "$MenuPath\BARA STUDIO.lnk"
 Delete "$MenuPath\Uninstall BARA STUDIO.lnk"
 Delete "$MenuPath\BARA STUDIO Help.lnk"
 RMDir "$MenuPath"
 ${EndIf}
 ReadINIStr $2 "$INSTDIR\studio-install.ini" "Setup" "OpenWith"
 ${If} $2 == 1
 StrCpy $4 "Software\Classes"
 ${If} $QA == "1"
 StrCpy $4 "$Key\Classes"
 ${EndIf}
 ReadRegStr $3 HKCU "$4\BARAStudio.Project\shell\open\command" ""
 ${If} $3 == '"$INSTDIR\BARA STUDIO.exe" -- "%1"'
 DeleteRegValue HKCU "$4\.barastudio\OpenWithProgids" "BARAStudio.Project"
 DeleteRegKey HKCU "$4\BARAStudio.Project"
 DeleteRegKey /ifempty HKCU "$4\.barastudio\OpenWithProgids"
 DeleteRegKey /ifempty HKCU "$4\.barastudio"
 ${EndIf}
 ${EndIf}
 SetOutPath "$TEMP"
 !include "${REMOVE}"
 Delete "$INSTDIR\Uninstall BARA STUDIO.exe"
 Delete "$INSTDIR\studio-install.ini"
 DeleteRegKey HKCU "$Key"
 RMDir "$INSTDIR"
 System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
 Goto done
 bad:
 MessageBox MB_ICONSTOP|MB_OK "$(un.Bad)" /SD IDOK
 SetErrorLevel 4
 Abort
 done:
SectionEnd
