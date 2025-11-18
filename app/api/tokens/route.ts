import { NextRequest, NextResponse } from "next/server";
import { getAssociatedTokenAddress, getAccount, getMint} from "@solana/spl-token";
import { getSupportedTokens, connection } from "@/app/lib/constants";
import { LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";

export async function GET(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const address = searchParams.get('address');

        if (!address) {
            return NextResponse.json({ error: 'Missing address parameter' }, { status: 400 });
        }

        // validate public key
        try {
            // will throw if invalid
            // eslint-disable-next-line no-new
            new PublicKey(address);
        } catch (e) {
            return NextResponse.json({ error: 'Invalid address parameter' }, { status: 400 });
        }

        const supportedTokens = await getSupportedTokens();
        const balances = await Promise.all(supportedTokens.map(token => getAccountBalance(token, address as string)));

        const tokens = supportedTokens.map((token, index) => ({
            ...token,
            balance: balances[index].toFixed(2),
            usdBalance: (balances[index] * Number(token.price)).toFixed(2)
        }));

        return NextResponse.json({
            tokens,
            totalBalance: tokens.reduce((acc, val) => acc + Number(val.usdBalance), 0).toFixed(2)
        })
    } catch (err) {
        console.error("/api/tokens error:", err);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

async function getAccountBalance(token: {
    name: string;
    mint: string;
    native: boolean;
    decimals: number
}, address: string) {
    if (token.native) {
        let balance = await connection.getBalance(new PublicKey(address));
        console.log("balance is " + balance)
        return balance / LAMPORTS_PER_SOL;
    }
    const ata = await getAssociatedTokenAddress(new PublicKey(token.mint), new PublicKey(address));

    try {
        const account = await getAccount(connection, ata);   
        // const mint = await getMint(connection, new PublicKey(token.mint));
        return Number(account.amount) / (10 ** token.decimals)
    } catch(e) {
        return 0;
    }
}
