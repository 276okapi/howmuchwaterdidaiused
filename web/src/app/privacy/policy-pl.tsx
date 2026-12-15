// Polish privacy policy (keep in step with policy-en.tsx). Fields still to fill in are marked with <Fill>.
import Link from "next/link";
import { Fill } from "./fill";

const SECTIONS = [
  ["admin", "Kto odpowiada za Twoje dane"],
  ["dane", "Jakie dane zbieramy"],
  ["cele", "Po co i na jakiej podstawie"],
  ["agent", "Webhook na Twoim komputerze"],
  ["inni", "Co widzą inni użytkownicy"],
  ["cookies", "Pliki cookie i pamięć przeglądarki"],
  ["odbiorcy", "Komu przekazujemy dane"],
  ["czas", "Jak długo przechowujemy dane"],
  ["prawa", "Twoje prawa"],
  ["bezpieczenstwo", "Bezpieczeństwo"],
  ["zmiany", "Zmiany polityki"],
];

export default function PolicyPl() {
  return (
      <article className="policy">
        <h1>Polityka prywatności</h1>
        <p className="updated">Ostatnia aktualizacja: 15 grudnia 2026</p>
        <p className="lead">
          Serwis howmuchwaterdidaiused pokazuje, ile pracujesz z asystentami AI, ile to kosztuje i ile wody na to
          zużywają serwery. Zbieramy tylko to, co jest do tego potrzebne. Treść Twoich promptów i nazwy projektów
          trafiają do nas wyłącznie wtedy, gdy sam na to pozwolisz.
        </p>

        <nav className="policy-toc" aria-label="Spis treści">
          <ol>{SECTIONS.map(([id, t]) => <li key={id}><a href={`#${id}`}>{t}</a></li>)}</ol>
        </nav>

        <h2 id="admin">1. Kto odpowiada za Twoje dane</h2>
        <p>
          Administratorami danych osobowych są wspólnie twórcy serwisu: Jakub Sikora i Piotr Sokolski
          (współadministratorzy, art. 26 RODO). Odpowiadamy razem za całe przetwarzanie opisane poniżej, a Ty możesz
          kierować sprawy do każdego z nas. W sprawach dotyczących danych napisz na{" "}
          <a href="mailto:info@howmuchwaterdidaiused.com">info@howmuchwaterdidaiused.com</a>.
        </p>

        <h2 id="dane">2. Jakie dane zbieramy</h2>
        <p><b>Konto.</b></p>
        <ul>
          <li>adres e-mail i nazwa wyświetlana,</li>
          <li>hasło, zapisane wyłącznie jako skrót kryptograficzny (nie znamy Twojego hasła).</li>
        </ul>
        <p><b>Kilka słów o Tobie.</b> Po pierwszym zalogowaniu pytamy o płeć i przedział wieku
          (oba z opcją „Wolę nie podawać”), o to, czym się zajmujesz, i czy pokazywać wodę w litrach, czy w galonach. Zmienisz to w każdej chwili w zakładce Konto.</p>
        <p><b>Sesje i bezpieczeństwo.</b></p>
        <ul>
          <li>identyfikator sesji, adres IP i informacja o przeglądarce (user agent), czas wygaśnięcia sesji,</li>
          <li>licznik prób logowania powiązany z adresem IP, służący do blokowania nadużyć,</li>
          <li>
            klucz webhooka: skrót kryptograficzny oraz zaszyfrowana kopia, dzięki której instalator i kod webhooka mają
            go od razu wpisanego.
          </li>
        </ul>
        <p><b>Statystyki wysyłane przez webhook</b>, dla każdego promptu:</p>
        <ul>
          <li>narzędzie, z którego pochodzi prompt (Claude Code, OpenAI Codex CLI, Cursor albo Antigravity),</li>
          <li>czas wysłania promptu i ostatniej odpowiedzi, czas pracy asystenta AI, identyfikator sesji asystenta,</li>
          <li>użyty model, liczby tokenów, liczba użytych narzędzi, szacowany koszt i szacowane zużycie wody,</li>
          <li>liczba znaków i słów promptu, czy zawierał pytanie, wklejony tekst albo obrazek,</li>
          <li>czy prompt został przerwany, zakończył się błędem albo był poprawiany w kolejnym prompcie,</li>
          <li>nazwa projektu (folderu), w którym pracujesz, albo zamiennik „projekt 1”, „projekt 2”…,</li>
          <li>
            <b>tylko jeśli to włączysz:</b> treść promptu (pierwsze 200 znaków) oraz prawdziwe nazwy projektów.
          </li>
        </ul>
        <p>
          <b>Nie zbieramy</b> odpowiedzi asystenta, zawartości Twoich plików, kodu ani ścieżek do folderów.
        </p>
        <p><b>Znajomi, grupy i ranking</b> (tylko jeśli z nich korzystasz):</p>
        <ul>
          <li>zaproszenia do znajomych i do grup: kto, kogo i kiedy zaprosił oraz czy zaproszenie przyjęto,</li>
          <li>
            grupy, do których należysz (nazwa, opis, Twoja rola, czy ukrywasz w niej swoje statystyki) oraz dziennik
            zdarzeń grupy: kto dołączył, odszedł, został usunięty albo zmienił ustawienia,
          </li>
          <li>udział w rankingu i wybrany do niego pseudonim.</li>
        </ul>
        <p>
          <b>Dane techniczne serwera.</b> Serwer, na którym działa serwis, zapisuje standardowe dzienniki dostępu:
          adres IP, czas i adres żądania, informację o przeglądarce i stronę, z której przyszło żądanie. Dzienniki
          prowadzi firma hostingowa (punkt 7) i trzyma je w miesięcznych archiwach.
        </p>

        <h2 id="cele">3. Po co i na jakiej podstawie</h2>
        <ul>
          <li>
            <b>Prowadzenie konta i pokazywanie raportu</b>: to usługa, z której korzystasz (art. 6 ust. 1 lit. b RODO).
          </li>
          <li>
            <b>Treść promptów i prawdziwe nazwy projektów</b>: na podstawie Twojej zgody (art. 6 ust. 1 lit. a RODO),
            którą wyrażasz, włączając te opcje w instalatorze albo w ustawieniach webhooka. Możesz ją w każdej chwili
            wycofać (punkt 4).
          </li>
          <li>
            <b>Płeć, wiek i zajęcie</b>: na podstawie Twojej zgody (art. 6 ust. 1 lit. a RODO), do zbiorczych statystyk
            i porównań z osobami o podobnej pracy. Innym użytkownikom ich nie pokazujemy. Płci ani wieku nie musisz podawać.
          </li>
          <li>
            <b>Znajomi i grupy</b>: to część usługi, z której korzystasz, gdy wyślesz albo przyjmiesz zaproszenie
            (art. 6 ust. 1 lit. b RODO).
          </li>
          <li>
            <b>Ranking pod pseudonimem</b>: na podstawie Twojej zgody (art. 6 ust. 1 lit. a RODO), którą wyrażasz,
            dołączając do rankingu. Możesz z niego wyjść w każdej chwili.
          </li>
          <li>
            <b>Uczciwe porównania</b>: dni z wynikami niemożliwymi przy prawdziwej pracy serwer oznacza automatycznie
            i pomija w rankingu, celach grup i statystykach wszystkich użytkowników. Twój własny raport się nie zmienia.
            To nasz prawnie uzasadniony interes w rzetelnych zestawieniach (art. 6 ust. 1 lit. f RODO).
          </li>
          <li>
            <b>Bezpieczeństwo</b>, np. limit prób logowania i dzienniki serwera: nasz prawnie uzasadniony interes
            w ochronie serwisu i kont (art. 6 ust. 1 lit. f RODO).
          </li>
        </ul>
        <p>Nie sprzedajemy danych, nie wyświetlamy reklam i nie profilujemy Cię w celach marketingowych.</p>

        <h2 id="agent">4. Webhook na Twoim komputerze</h2>
        <p>
          Webhook czyta lokalne zapisy rozmów z asystentem AI (Claude Code, OpenAI Codex CLI, Cursor albo
          Antigravity: te, które wybierzesz przy instalacji), liczy z nich statystyki
          i wysyła je na Twoje konto. Anonimizacja odbywa się na Twoim komputerze, zanim cokolwiek zostanie wysłane:
          gdy treść promptów jest wyłączona, nie opuszcza ona komputera, a nazwy projektów są zamieniane na numery.
        </p>
        <p>
          Gdy wyłączysz udostępnianie treści albo nazw projektów, przy najbliższej synchronizacji webhook wyśle historię
          ponownie bez tych danych i zastąpi nimi wcześniej zapisane wpisy. Webhook możesz w każdej chwili odinstalować;
          dane wysłane wcześniej zostają na koncie do jego usunięcia.
        </p>

        <h2 id="inni">5. Co widzą inni użytkownicy</h2>
        <ul>
          <li>
            <b>szukanie znajomych</b>: osoba, która wpisze dokładnie Twój adres e-mail, zobaczy Twoją nazwę i może wysłać
            Ci zaproszenie; adresów nie da się wyszukać po fragmencie,
          </li>
          <li>
            <b>znajomi</b> (po przyjęciu zaproszenia): Twoją nazwę oraz zbiorcze liczby: wodę i prompty dziś, w najlepszym
            dniu i łącznie, a także narzędzie AI, którego używasz najczęściej. Treści promptów i nazw projektów nie widzą,
          </li>
          <li>
            <b>członkowie Twoich grup</b>: Twoją nazwę i adres e-mail oraz Twoje statystyki w grupie, chyba że je
            w tej grupie ukryjesz,
          </li>
          <li>
            <b>ranking</b>: tylko Twój pseudonim, zużytą wodę i liczbę promptów, i tylko jeśli do niego dołączysz;
            widzą go wyłącznie zalogowani użytkownicy. Imienia ani adresu e-mail w rankingu nie pokazujemy,
          </li>
          <li>
            <b>wszyscy zalogowani</b>: łączne statystyki serwisu (np. łączna woda i liczba użytkowników), w których
            Twoje liczby są tylko częścią sumy.
          </li>
        </ul>

        <h2 id="cookies">6. Pliki cookie i pamięć przeglądarki</h2>
        <ul>
          <li>używamy niezbędnego pliku cookie z identyfikatorem sesji, żeby utrzymać Cię zalogowanego, oraz jednego, który pamięta wybrany język,</li>
          <li>
            w pamięci Twojej przeglądarki zapisujemy wybrany motyw (jasny, ciemny, jak w systemie), język oraz to,
            które zbiorniki w zakładce Kubełek już widziałeś (żeby oznaczyć nowe),
          </li>
          <li>nie używamy plików cookie reklamowych ani narzędzi analitycznych firm trzecich.</li>
        </ul>

        <h2 id="odbiorcy">7. Komu przekazujemy dane</h2>
        <ul>
          <li>
            firmie hostingowej VH.PL Prociv Sp. z o.o., ul. Czerniawska 2A/27, 50-576 Wrocław, na której serwerach
            w Polsce działa serwis i jego baza danych. Ta sama firma obsługuje skrzynkę pocztową, z której wysyłamy
            wiadomości z kodem potwierdzającym adres i z linkiem do zmiany hasła (adres e-mail i treść wiadomości).
          </li>
        </ul>
        <p>Twoje dane nie opuszczają Europejskiego Obszaru Gospodarczego.</p>
        <p>Poza tym nie udostępniamy Twoich danych nikomu, chyba że wymaga tego prawo.</p>

        <h2 id="czas">8. Jak długo przechowujemy dane</h2>
        <ul>
          <li>
            dane konta i statystyki: do czasu usunięcia konta. Razem z kontem usuwamy też Twoje znajomości, członkostwa
            w grupach, a Twoje wpisy w dziennikach zdarzeń grup usuwamy albo anonimizujemy. Grupy, których jesteś właścicielem, przechodzą na członka
            z najdłuższym stażem, a ich nazwa i opis zostają,
          </li>
          <li>sesje: do ich wygaśnięcia albo wylogowania,</li>
          <li>dzienniki serwera: <Fill>[okres, potwierdzić w VH.PL]</Fill>.</li>
        </ul>

        <h2 id="prawa">9. Twoje prawa</h2>
        <p>
          Masz prawo dostępu do swoich danych, ich sprostowania, usunięcia, ograniczenia przetwarzania, przeniesienia
          oraz sprzeciwu wobec przetwarzania opartego na prawnie uzasadnionym interesie. Zgodę możesz wycofać
          w każdej chwili; nie wpływa to na zgodność z prawem wcześniejszego przetwarzania. Konto razem ze wszystkimi
          danymi usuniesz sam w zakładce Konto („Usuń konto”). Aby skorzystać z innych praw, napisz na{" "}
          <a href="mailto:info@howmuchwaterdidaiused.com">info@howmuchwaterdidaiused.com</a>.
        </p>
        <p>
          Możesz też złożyć skargę do Prezesa Urzędu Ochrony Danych Osobowych (ul. Stawki 2, 00-193 Warszawa).
        </p>

        <h2 id="bezpieczenstwo">10. Bezpieczeństwo</h2>
        <ul>
          <li>połączenie z serwisem i wysyłka danych przez webhook są szyfrowane (HTTPS),</li>
          <li>hasła i klucze API przechowujemy jako skróty kryptograficzne, a kopię klucza webhooka w postaci zaszyfrowanej,</li>
          <li>jeśli Twój klucz webhooka mógł wyciec, wygenerujesz nowy w zakładce Konto; stary przestaje działać od razu.</li>
        </ul>

        <h2 id="zmiany">11. Zmiany polityki</h2>
        <p>
          Jeśli zmienimy sposób przetwarzania danych, zaktualizujemy tę stronę i datę na górze. O istotnych zmianach
          poinformujemy zalogowanych użytkowników.
        </p>

        <p style={{ marginTop: 32 }}>
          <Link href="/about">Co znajdziesz po zalogowaniu</Link>
        </p>
      </article>
  );
}
