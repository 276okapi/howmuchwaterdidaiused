#!/usr/bin/env bash
# Builds ../howmuchwaterdidaiused-setup.exe with Mono on Linux/macOS (on Windows use build.cmd).
# Compiles against the .NET Framework 4.5 reference assemblies, not Mono's own libraries: Mono has
# newer overloads (e.g. String.TrimEnd(char)) that Windows' .NET Framework lacks, and an .exe bound
# to them crashes on start with MissingMethodException. Needs: apt install mono-devel
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
A=/usr/lib/mono/4.5-api
[ -f "$A/mscorlib.dll" ] || { echo "Brak $A (zainstaluj mono-devel)"; exit 1; }
mcs -nologo -langversion:5 -target:winexe -codepage:65001 -nostdlib -lib:"$A" \
  -r:"$A/mscorlib.dll" -r:"$A/System.dll" -r:"$A/System.Core.dll" -r:"$A/System.Windows.Forms.dll" \
  -r:"$A/System.Drawing.dll" -r:"$A/System.Web.Extensions.dll" \
  -out:../howmuchwaterdidaiused-setup.exe Setup.cs
echo "Gotowe: $(cd .. && pwd)/howmuchwaterdidaiused-setup.exe"
