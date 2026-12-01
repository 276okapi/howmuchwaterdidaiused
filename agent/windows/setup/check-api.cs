// Run by build-mono.sh. Resolves every type and member the exe references against the .NET Framework 4.5 reference
// assemblies only: what is missing there would be a MissingMethodException / TypeLoadException on Windows.
using System; using System.Linq; using Mono.Cecil;
class Check {
  static int Main(string[] a) {
    var r = new DefaultAssemblyResolver();
    foreach (var d in r.GetSearchDirectories()) r.RemoveSearchDirectory(d);
    r.AddSearchDirectory("/usr/lib/mono/4.5-api");
    var m = ModuleDefinition.ReadModule(a[0], new ReaderParameters { AssemblyResolver = r });
    Console.WriteLine("runtime " + m.RuntimeVersion + ", refs: " + string.Join(", ", m.AssemblyReferences.Select(x => x.Name + " " + x.Version)));
    int bad = 0, ok = 0;
    foreach (var t in m.GetTypeReferences()) {
      try { if (t.Resolve() == null) { Console.WriteLine("MISSING TYPE " + t.FullName); bad++; } else ok++; }
      catch (Exception e) { Console.WriteLine("MISSING TYPE " + t.FullName + " (" + e.Message + ")"); bad++; }
    }
    foreach (var mr in m.GetMemberReferences()) {
      try { if (mr.Resolve() == null) { Console.WriteLine("MISSING " + mr.FullName); bad++; } else ok++; }
      catch (Exception e) { Console.WriteLine("MISSING " + mr.FullName + " (" + e.Message + ")"); bad++; }
    }
    Console.WriteLine(ok + " resolved, " + bad + " missing");
    return bad == 0 ? 0 : 1;
  }
}
