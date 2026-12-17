import assert from 'node:assert/strict'
import test from 'node:test'
import { acceptsGroupSnapshot,canCheckoutGroup,canEditGroup,groupBrowseLabel,groupClock,groupDeliveryPhone,groupIsOpen,isGroupFinished,readGroupShopping,writeGroupShopping,parseGroupInvite } from '../src/domain/groupCommerce.ts'

const epoch=Date.parse('2026-12-15T12:00:00Z')
const room={id:'r',inviteCode:'a',status:'OPEN',expiresAt:new Date(epoch+90000).toISOString(),revision:5,isOwner:true,isMember:true,members:[{isMe:true}]}

test('a room closes at its deadline and ready members cannot mutate it',()=>{
 assert.equal(groupClock(room,epoch),'1:30')
 assert.equal(groupClock(room,epoch+99999),'0:00')
 assert.equal(groupIsOpen(room,epoch+90000),false)
 assert.equal(canEditGroup(room,epoch),true)
 assert.equal(canEditGroup({...room,members:[{isMe:true,readyAt:'now'}]},epoch),false)
 assert.equal(canEditGroup({...room,isMember:false},epoch),false)
})
test('snapshot admission rejects old revisions and conflicting invites',()=>{
 assert.equal(acceptsGroupSnapshot(room,{...room,revision:4},'a'),false)
 assert.equal(acceptsGroupSnapshot(room,{...room,revision:5,checkoutInProgress:true},'a'),true)
 assert.equal(acceptsGroupSnapshot(room,{...room,inviteCode:'b',revision:7},'a'),false)
})
test('host checkout and terminal rules match storefront',()=>{
 const locked={...room,status:'LOCKED'}
 assert.equal(canCheckoutGroup(locked),true)
 assert.equal(canCheckoutGroup({...locked,isOwner:false}),false)
 assert.equal(canCheckoutGroup({...locked,checkoutInProgress:true}),false)
 assert.equal(isGroupFinished({...room,status:'ORDERED',order:{status:'shipping'}}),false)
 assert.equal(isGroupFinished({...room,status:'ORDERED',order:{status:'cancelled'}}),true)
 assert.equal(isGroupFinished({...room,status:'EXPIRED'}),true)
 assert.equal(groupDeliveryPhone('0900 000 000'),true)
 assert.equal(groupDeliveryPhone('0000----'),false)
})
test('only the invite code and shopping mode are persisted',()=>{
 const data=new Map<string,string>()
 const storage={getItem:(key:string)=>data.get(key)??null,setItem:(key:string,val:string)=>{data.set(key,val)},removeItem:(key:string)=>{data.delete(key)}}
 writeGroupShopping(storage,{code:'a',mode:'group'})
 assert.deepEqual(readGroupShopping(storage),{code:'a',mode:'group'})
 writeGroupShopping(storage,null)
 assert.equal(readGroupShopping(storage),null)
})

test('invite parsing maps only the code, never a pasted origin',()=>{
 assert.equal(parseGroupInvite('abc_12'),'abc_12')
 assert.equal(parseGroupInvite('http://localhost:5175/#tham-gia/abc_12'),'abc_12')
 assert.equal(parseGroupInvite('/live/group-order/abc_12'),'abc_12')
 assert.equal(parseGroupInvite('https://example.test/elsewhere'),null)
})

test('the browse link describes only a verified room that still needs action',()=>{
 const members=[{readyAt:'now'},{readyAt:'now'},{readyAt:null}]
 const open={...room,members}
 const locked={...open,status:'LOCKED'}
 assert.equal(groupBrowseLabel(open,epoch),'2/3 đã chốt')
 assert.equal(groupBrowseLabel(open,epoch+90000),'')
 assert.equal(groupBrowseLabel({...open,isMember:false},epoch),'')
 assert.equal(groupBrowseLabel({...open,status:'ORDERED'},epoch),'')
 assert.equal(groupBrowseLabel({...open,expiresAt:'invalid'},epoch),'')
 assert.equal(groupBrowseLabel(locked,epoch),'Tiếp tục nhận hàng')
 assert.equal(groupBrowseLabel({...locked,isOwner:false},epoch),'Chờ trưởng nhóm')
})
