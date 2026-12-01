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

# Check: every type and method the .exe uses must exist in .NET Framework 4.5 (otherwise it crashes on
# Windows the way the TrimEnd(char) build did). Uses Mono.Cecil from mono's GAC.
CECIL=$(ls /usr/lib/mono/gac/Mono.Cecil/0.11*/Mono.Cecil.dll 2>/dev/null | head -1 || true)
if [ -n "$CECIL" ]; then
  T=$(mktemp -d)
  cp "$CECIL" "$T/"
  mcs -nologo -r:"$T/Mono.Cecil.dll" -r:System.Core check-api.cs -out:"$T/check-api.exe" >/dev/null
  mono "$T/check-api.exe" ../howmuchwaterdidaiused-setup.exe | tail -1
  mono "$T/check-api.exe" ../howmuchwaterdidaiused-setup.exe >/dev/null || { mono "$T/check-api.exe" ../howmuchwaterdidaiused-setup.exe; rm -rf "$T"; echo "BŁĄD: .exe używa API, którego nie ma w .NET Framework"; exit 1; }
  rm -rf "$T"
else
  # in CI the check is required (REQUIRE_API_CHECK=1)
  [ "${REQUIRE_API_CHECK:-}" = "1" ] && { echo "BŁĄD: brak Mono.Cecil do sprawdzenia API"; exit 1; }
  echo "(bez sprawdzenia API: brak Mono.Cecil, apt install mono-devel)"
fi
echo "Gotowe: $(cd .. && pwd)/howmuchwaterdidaiused-setup.exe"
