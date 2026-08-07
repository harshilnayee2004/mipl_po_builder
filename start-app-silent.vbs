Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
strPath = fso.GetAbsolutePathName(".") & "\start-app.bat"
WshShell.Run "cmd /c """ & strPath & """", 0, False
