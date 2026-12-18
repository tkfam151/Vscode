package net.classcode.app;

import java.nio.charset.Charset;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.X509EncodedKeySpec;

import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * The board's side of docs/js/screen-share.js: a P-256 key the board announces, the AES-GCM
 * key it shares with a teacher's page (SHA-256 of the ECDH secret + a label), and opening
 * sealed messages. Plain Java, no Android classes.
 */
final class ShareCrypto {
    private static final Charset UTF8 = Charset.forName("UTF-8");
    private static final byte[] LABEL = "classcode-share-v1".getBytes(UTF8);
    private final KeyPair pair;

    ShareCrypto() throws GeneralSecurityException {
        KeyPairGenerator g = KeyPairGenerator.getInstance("EC");
        g.initialize(new ECGenParameterSpec("secp256r1"));
        pair = g.generateKeyPair();
    }

    /** The public key as X.509 SubjectPublicKeyInfo (what WebCrypto calls "spki"). */
    byte[] publicKey() {
        return pair.getPublic().getEncoded();
    }

    byte[] sessionKey(byte[] theirSpki) throws GeneralSecurityException {
        PublicKey theirs = KeyFactory.getInstance("EC").generatePublic(new X509EncodedKeySpec(theirSpki));
        KeyAgreement a = KeyAgreement.getInstance("ECDH");
        a.init(pair.getPrivate());
        a.doPhase(theirs, true);
        MessageDigest sha = MessageDigest.getInstance("SHA-256");
        sha.update(a.generateSecret());
        sha.update(LABEL);
        return sha.digest();
    }

    static byte[] open(byte[] key, byte[] iv, byte[] sealed, String aad) throws GeneralSecurityException {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, iv));
        c.updateAAD(aad.getBytes(UTF8));
        return c.doFinal(sealed);
    }

    /** Seals bytes for a teacher's page: a fresh 12-byte iv, then AES-GCM with the label as extra data. */
    static byte[][] seal(byte[] key, byte[] plain, String aad) throws GeneralSecurityException {
        byte[] iv = new byte[12];
        new java.security.SecureRandom().nextBytes(iv);
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, iv));
        c.updateAAD(aad.getBytes(UTF8));
        return new byte[][] {iv, c.doFinal(plain)};
    }
}
