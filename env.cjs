const fs=require('fs'),crypto=require('crypto')
const secret=()=>crypto.randomBytes(32).toString('hex')
fs.writeFileSync('.env',['DB_PASSWORD='+secret(),'JWT_SECRET='+secret(),'ADMIN_PASSWORD='+secret(),'DEMO=no',''].join('\n'),{flag:'wx',mode:0o600})
console.log('Settings written to .env')
