Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
strDesktop = WshShell.SpecialFolders("Desktop")
strWorkDir = fso.GetAbsolutePathName(".")
strShortcut = strDesktop & "\MIPL PO Builder.lnk"

Set objLink = WshShell.CreateShortcut(strShortcut)
objLink.TargetPath = "wscript.exe"
objLink.Arguments = """" & strWorkDir & "\start-app-silent.vbs"""
objLink.WorkingDirectory = strWorkDir
objLink.IconLocation = strWorkDir & "\app-icon-rounded.ico, 0"
objLink.Description = "MIPL PO Builder - Enterprise Desktop Application"
objLink.Save

WScript.Echo "🎉 Success! Desktop Shortcut 'MIPL PO Builder' created on your Desktop."
