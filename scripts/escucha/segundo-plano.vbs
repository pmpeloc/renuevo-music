' Abre el Modo Escucha sin ventana. Lo que va haciendo queda en %LOCALAPPDATA%\renuevo-escucha\registro.txt
Set shell = CreateObject("WScript.Shell")
here = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
shell.Run "cmd /c """"" & here & "\Modo Escucha.cmd"" oculto""", 0, False
