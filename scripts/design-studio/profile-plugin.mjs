// Apply the same preview to the student pilot and the role-based WEB renderer.
import {fileURLToPath} from 'node:url'
export function profileStudyPlugin(){
  return {
    name:'design-live-profile',enforce:'pre',
    transform(code,id){
      if(!id.replaceAll('\\','/').endsWith('/app/(host)/profil/ProfileSettings.tsx'))return
      const signature='export function ProfileSettings('
      if(!code.includes(signature))throw new Error('Review the profile entry point')
      const modulePath=fileURLToPath(new URL('./profile-study.tsx',import.meta.url)).replaceAll('\\','/')
      return code.replace(signature,'function BaseProfileSettings(')+'\nimport {ProfileStudy} from '+JSON.stringify(modulePath)+`
export function ProfileSettings(props:Parameters<typeof BaseProfileSettings>[0]){
  const {role,base}=useHost()
  return <ProfileStudy role={role} base={base} inline={props.inline}><BaseProfileSettings {...props}/></ProfileStudy>
}
`
    }
  }
}
