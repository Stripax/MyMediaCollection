MINUN KOKOELMANI – WINDOWS

Käynnistä MyMediaCollection.exe. Sovellus avaa selaimen osoitteeseen
http://127.0.0.1:5158. Visual Studiota, Node.js:ää tai erillistä .NET-asennusta
ei tarvita. Pidä exe, wwwroot, bootstrap ja asetustiedostot samassa kansiossa.
Voit kopioida julkaisukansion Minun Kokoelmani.lnk -pikakuvakkeen työpöydälle.
Exe ja pikakuvake käyttävät samaa kuvaa kuin selaimen välilehti. Kuvake sisältää
useita kokoja eri näyttötarkkuuksia varten. Valmis pikakuvake osoittaa tähän
julkaisukansioon. Jos siirrät kansion, luo exe-tiedostosta uusi pikakuvake.

Sovelluksen konsoli-ikkuna jää auki. Sulje se tai paina Ctrl+C lopettaaksesi
sovelluksen. Selainvälilehden sulkeminen ei lopeta palvelinta.
Toinen exe-käynnistys avaa jo käynnissä olevan sovelluksen selaimeen.

ENSIMMÄINEN KÄYNNISTYS JA KOKOELMA
Ensimmäinen käynnistys kopioi bootstrap/collection.db-tiedoston sijaintiin
%LOCALAPPDATA%/MyMediaCollection/MyMediaCollection.db vain, jos siellä ei vielä
ole tietokantaa. Olemassa olevaa kokoelmaa ei korvata. Alkuperäinen projektin
tietokanta ja julkaisun yhteydessä tehty varmuuskopio säilyvät ennallaan.

Exe-version muutokset tallentuvat tähän sovellustietohakemiston tietokantaan.
Projektin kehitysversio käyttää edelleen projektin alkuperäistä tietokantaa;
nämä kaksi kokoelmaa eivät päivity automaattisesti toistensa mukana.
Ota käytössä olevasta tietokannasta säännölliset varmuuskopiot sovelluksen ollessa
suljettuna. Älä korvaa tietokantaa kopioimalla vanhaa julkaisuversiota sen päälle.

PÄIVITYKSET
Pura uusi versio omaan uuteen kansioonsa. Lopeta ensin vanha sovellus ja
käynnistä uusi exe. Käytössä oleva kokoelma säilyy sovellustietohakemistossa.
Sovellus ei suorita tietokannan skeemamuutoksia automaattisesti. Jos päivityksen
ohje edellyttää migraatioita, ota ensin varmuuskopio ja noudata sitä.

VERKKOHAUT
Samalla Windows-käyttäjällä kehitysversioon tallennetut .NET user-secrets
avaimet toimivat myös tässä versiossa. Avaimia ei ole sisällytetty pakettiin.
Jos avaimia ei vielä ole, kopioi settings.example.json sijaintiin
%LOCALAPPDATA%/MyMediaCollection/settings.json ja täytä palveluiden avaimet.
Tyhjiä esimerkkiarvoja ei tarvitse kopioida, jos käytät jo user-secrets-avaimia.
Internet tarvitaan verkkohakuihin ja ulkoisiin kansikuviin.

Sovellus on vain paikallista käyttöä varten. Paketti sisältää henkilökohtaisen
kokoelmasi bootstrap-kopion; älä jaa pakettia julkisesti.
