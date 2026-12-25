#!/usr/bin/env python3
"""FoZ-only outbound relay. No public listener, no shell or admin routes."""
import argparse
import asyncio
import json
import logging
import os
from pathlib import Path
from websockets.asyncio.client import connect
import private_studio as studio

async def main():
    parser=argparse.ArgumentParser();parser.add_argument('--endpoint',required=True);parser.add_argument('--provider',action='append',nargs=3,required=True);args=parser.parse_args()
    if len(args.provider)>2 or not args.endpoint.startswith('wss://'):parser.error('Invalid configuration')
    studio.PROVIDERS=args.provider
    token=Path(os.environ['CREDENTIALS_DIRECTORY'],'relay-token').read_text().strip()
    while True:
        try:
            async with connect(args.endpoint,additional_headers={'Authorization':'Bearer '+token},open_timeout=15,ping_interval=None,max_size=4096) as ws:
                logging.info('FoZ public relay connected')
                async for raw in ws:
                    message=None
                    try:
                        message=json.loads(raw); data=message['payload']; ident=message['id']
                        prompt=data.get('prompt');genre=data.get('genre');bpm=data.get('bpm')
                        if not isinstance(ident,str) or not isinstance(prompt,str) or not 0<len(prompt.strip())<=600 or genre not in studio.GENRES or type(bpm) is not int or not 30<=bpm<=300:
                            continue
                        result=await asyncio.to_thread(studio.generate,prompt,genre,bpm)
                        await ws.send(json.dumps({'id':ident,'ok':True,'result':result},separators=(',',':')))
                    except (ValueError,TypeError,KeyError,AttributeError,RuntimeError):
                        if isinstance(message,dict) and isinstance(message.get('id'),str):await ws.send(json.dumps({'id':message['id'],'ok':False}))
        except Exception as e:logging.warning('FoZ relay reconnect: %s',type(e).__name__)
        await asyncio.sleep(5)

if __name__=='__main__':
    logging.basicConfig(level=logging.INFO);asyncio.run(main())
