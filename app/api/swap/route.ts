import { authConfig } from "@/app/lib/auth";
import { getServerSession } from "next-auth";
import { NextRequest, NextResponse } from "next/server";
import db from "@/app/db";
import { Connection, Keypair, VersionedTransaction } from "@solana/web3.js";

export async function POST(req: NextRequest) {
    try {
        const connection = new Connection("https://mainnet.helius-rpc.com/?api-key=a096770e-2525-47af-ad8d-095a33c8c2d6");
        const data: {
            quoteResponse: any
        } = await req.json();

        if (!data?.quoteResponse) {
            return NextResponse.json({ error: 'Missing quoteResponse in request body' }, { status: 400 });
        }

        const session = await getServerSession(authConfig);
        if (!session?.user) {
            return NextResponse.json({ message: "You are not logged in" }, { status: 401 });
        }

        const solWallet = await db.solWallet.findFirst({ where: { userId: session.user.uid } });
        if (!solWallet) {
            return NextResponse.json({ message: "Couldn't find associated solana wallet" }, { status: 401 });
        }

        const jupRes = await fetch('https://lite-api.jup.ag/swap/v1/quote', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                quoteResponse: data.quoteResponse,
                userPublicKey: solWallet.publicKey,
                wrapAndUnwrapSol: true
            })
        });

        if (!jupRes.ok) {
            const body = await jupRes.text();
            console.error('Jupiter swap quote failed:', jupRes.status, body);
            return NextResponse.json({ error: 'Failed to fetch swap transaction from Jupiter' }, { status: 502 });
        }

        const { swapTransaction } = await jupRes.json();
        if (!swapTransaction) {
            console.error('Jupiter did not return a swapTransaction. Response:', await jupRes.text());
            return NextResponse.json({ error: 'Swap transaction not available from Jupiter' }, { status: 502 });
        }

        // deserialize and sign
    const swapTransactionBuf = Buffer.from(swapTransaction, 'base64');
    // Convert Buffer to Uint8Array for the web3.js type signature
    const swapTransactionUint8 = Uint8Array.from(swapTransactionBuf);
    const transaction = VersionedTransaction.deserialize(swapTransactionUint8);
        const keypair = getPrivateKeyFromDb(solWallet.privateKey);
        transaction.sign([keypair]);

        const latestBlockHash = await connection.getLatestBlockhash();
        const rawTransaction = transaction.serialize();
        const txid = await connection.sendRawTransaction(rawTransaction, { skipPreflight: true, maxRetries: 2 });
        await connection.confirmTransaction({
            blockhash: latestBlockHash.blockhash,
            lastValidBlockHeight: latestBlockHash.lastValidBlockHeight,
            signature: txid
        });

        // Return both keys so existing client code that expects `txnId` keeps working.
        return NextResponse.json({ txid, txnId: txid });
    } catch (err) {
        console.error('/api/swap error:', err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

function getPrivateKeyFromDb(privateKey: string) {
    const arr = privateKey.split(",").map(x => Number(x));
    const privateKeyUintArr = Uint8Array.from(arr);
    const keypair = Keypair.fromSecretKey(privateKeyUintArr);
    return keypair;
}
